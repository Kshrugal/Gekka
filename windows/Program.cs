using System.Text.Json;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using NAudio.CoreAudioApi;

sealed partial class GekkaWindow : Form
{
    readonly WebView2 web = new() { Dock = DockStyle.Fill };
    readonly System.Windows.Forms.Timer timer = new() {Interval = 800};
    readonly string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Gekka");
    string? previous;

    record Command(string id,int model,int key,int value,int token);
    [DllImport("GekkaUSB.dll", CallingConvention=CallingConvention.Cdecl)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.ApplicationDirectory)]
    static extern int gk_run(int model,int key,int value,[Out] int[] state);
    static readonly object usbLock = new();
    static string Execute(Command c)
    {
        var state=new int[8];
        int status=-8;
        try {
            using var api=new MMDeviceEnumerator();
            using var d=api.GetDevice(c.id);
            if(d.ID==c.id) {
                if(c.model==0 && c.key==3 && c.value>=0 && c.value<=100){
                    d.AudioEndpointVolume.MasterVolumeLevelScalar=c.value/100f;
                    status=1;
                } else if(Transport.ForEndpoint(d.ID)=="USB"){
                    lock(usbLock) status=gk_run(c.model,c.key,c.value,state);
                }
            }
        } catch(DllNotFoundException){status=-7;}
          catch(COMException){status=-4;}
        return JsonSerializer.Serialize(new {c.token,status,state});
    }

    static string Outputs()
    {
        using var api = new MMDeviceEnumerator();
        string? current = null;
        try {
            using var device = api.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            current = device.ID;
        } catch (System.Runtime.InteropServices.COMException) { }
        var result = new List<object>();
        foreach (var endpoint in api.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
        {
            using var d = endpoint;
            int rate = 0, bits = 0, channels = 0;
            try {
                using var client = d.AudioClient;
                var format = client.MixFormat;
                rate = format.SampleRate;
                bits = format.BitsPerSample;
                channels = format.Channels;
            } catch (System.Runtime.InteropServices.COMException) { }
            int volume=-1;
            try { volume=(int)Math.Round(d.AudioEndpointVolume.MasterVolumeLevelScalar*100); }
            catch(COMException) { }
            bool playing=false;
            try {playing=d.AudioMeterInformation.MasterPeakValue>0.00001f;} catch(COMException){}
            result.Add(new {playing,id=d.ID, name=d.FriendlyName, active=d.ID==current, rate, bits,
                channels, volume, transport=Transport.ForEndpoint(d.ID)});
        }
        return JsonSerializer.Serialize(result);
    }

    async Task Scan(bool force)
    {
        try {
            var json = Outputs();
            if (force || previous != json)
            {
                await web.ExecuteScriptAsync($"window.receive({json})");
                previous = json;
            }
        } catch (System.Runtime.InteropServices.COMException) { previous = null; }
    }

    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr w,IntPtr l);
    Rectangle? savedBounds;
    void ToggleFullScreen(){
        if(savedBounds is Rectangle restore){
            Bounds=restore;
            savedBounds=null;
            Padding=new Padding(6);
        } else {
            savedBounds=Bounds;
            Padding=Padding.Empty;
            Bounds=Screen.FromControl(this).Bounds;
        }
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x312 && (int)m.WParam is >=500 and <504){
            _=web.ExecuteScriptAsync($"shortcut('{actions[(int)m.WParam-500]}')");return;
        }
        base.WndProc(ref m);
        if(m.Msg!=0x84 || savedBounds!=null)return;
        var pos=PointToClient(Cursor.Position);
        int x=pos.X<6?0:pos.X>=Width-6?2:1;
        int y=pos.Y<6?0:pos.Y>=Height-6?2:1;
        int[] hit={13,12,14,10,1,11,16,15,17};
        m.Result=(IntPtr)hit[y*3+x];
    }

    public GekkaWindow()
    {
        Text = "Gekka";
        MinimumSize = new Size(860,650);
        ClientSize = new Size(1100,780);
        FormBorderStyle=FormBorderStyle.None;
        Padding=new Padding(6);
        BackColor=Color.FromArgb(35,69,92);
        var spectrum=new Spectrum(script=>web.ExecuteScriptAsync(script));
        FormClosing+=(_,_)=>spectrum.Dispose();
        var tray=new NotifyIcon {Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath),Text="Gekka",Visible=true,ContextMenuStrip=new ContextMenuStrip()};
        bool applied=false;
        foreach(var action in new[]{"Live","Equalizer","eq","up","down","Monitor"}){
            string label=action switch {"eq"=>"Toggle EQ","up"=>"Volume +","down"=>"Volume −",_=>action};
            tray.ContextMenuStrip.Items.Add(label,null,async (_,_)=>{
                if(action is "Live" or "Monitor" or "Equalizer"){WindowState=FormWindowState.Normal;Activate();}
                if(web.CoreWebView2!=null)await web.ExecuteScriptAsync($"quickAction('{action}')");
            });
        }
        tray.ContextMenuStrip.Items.Add("Quit",null,(_,_)=>Close());
        FormClosed+=(_,_)=>{tray.Dispose();if(applied)Equalizer.Set("off");};
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        FormClosed += (_,_)=>timer.Dispose();
        Shown += async (_,_)=>{
            try {
                Directory.CreateDirectory(folder);
                var file = Path.Combine(folder,"library.json");
                var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(folder,"WebView"));
                await web.EnsureCoreWebView2Async(env);
                var home = new Uri(Path.Combine(AppContext.BaseDirectory,"web","index.html"));
                web.CoreWebView2.NavigationStarting += (_,e)=>e.Cancel = new Uri(e.Uri)!=home;
                web.CoreWebView2.WebMessageReceived += async (_,e)=>{
                    if (new Uri(e.Source)!=home) return;
                    var s = e.TryGetWebMessageAsString();
                    try {
                        if(s.StartsWith("media:")){
                            byte key=s switch {"media:previous"=>0xb1,"media:nextTrack"=>0xb0,_=>(byte)0xb3};
                            keybd_event(key,0,0,0);keybd_event(key,0,2,0);
                        }
                        else if(s.StartsWith("mini:"))Mini(s=="mini:on");
                        else if(s.StartsWith("keys:"))KeysEnabled(s=="keys:on");
                        else if(s.StartsWith("eco:"))spectrum.Eco(s=="eco:on");
                        else if(s.StartsWith("library:"))await LibraryFile(s=="library:save",file);
                        else if(s.StartsWith("mix:"))await Mix(s[4..]);
                        else if(s.StartsWith("eq:")){
                            var status=s=="eq:link"?Equalizer.Link():Equalizer.Set(s[3..]);
                            if(status=="apo"||status=="off")applied=status=="apo";
                            await web.ExecuteScriptAsync($"eqStatus({JsonSerializer.Serialize(status)})");
                        }
                        else if(s.StartsWith("scope:"))await spectrum.Start(s[6..]);
                        else if(s=="win:close")Close();
                        else if(s=="win:min")WindowState=FormWindowState.Minimized;
                        else if(s=="win:full" && fullDeck==null)ToggleFullScreen();
                        else if(s=="win:drag" && savedBounds==null) {
                            ReleaseCapture();
                            SendMessage(Handle,0xA1,(IntPtr)2,IntPtr.Zero);
                        }
                        else if(s.StartsWith("control:")){
                            var command=JsonSerializer.Deserialize<Command>(s[8..]);
                            if(command!=null){
                                var reply=await Task.Run(()=>Execute(command));
                                await web.ExecuteScriptAsync($"window.controlReply({reply})");
                                if(command.model==0)await Scan(true);
                            }
                        } else if (s=="scan") await Scan(true);
                        else if (s=="load") {
                            var library = File.Exists(file)?File.ReadAllText(file):"";
                            await web.ExecuteScriptAsync($"window.restore({JsonSerializer.Serialize(library)})");
                            timer.Start();
                        } else if (s.StartsWith("{")) {
                            File.WriteAllText(file+".tmp",s);
                            File.Move(file+".tmp",file,true);
                        }
                    } catch (Exception ex) { MessageBox.Show(ex.Message,"Gekka"); }
                };
                timer.Tick += async (_,_)=>await Scan(false);
                web.CoreWebView2.NavigationStarting+=(_,_)=>spectrum.Stop();
                web.Source = home;
            } catch (Exception ex) { MessageBox.Show(ex.Message,"Gekka startup"); Close(); }
        };
    }

    [STAThread]
    static void Main() {
        ApplicationConfiguration.Initialize();
        Application.Run(new GekkaWindow());
    }
}
