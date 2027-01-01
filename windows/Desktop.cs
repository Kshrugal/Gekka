using System.Runtime.InteropServices;
using System.Text.Json;
using NAudio.CoreAudioApi;

sealed partial class GekkaWindow {
    Rectangle? fullDeck;
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint vk);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk,byte scan,uint flags,UIntPtr extra);
    readonly string[] actions={"mini","eq","A","B"};
    void KeysEnabled(bool enabled){
        for(int i=0;i<4;i++)UnregisterHotKey(Handle,500+i);
        if(!enabled)return;
        for(int i=0;i<4;i++){
            if(RegisterHotKey(Handle,500+i,0x4003,"GEAB"[i]))continue;
            KeysEnabled(false);
            _=web.ExecuteScriptAsync("shortcutStatus(false)");
            return;
        }
    }
    void Mini(bool enabled){
        if(enabled && fullDeck==null){
            if(savedBounds!=null)ToggleFullScreen();
            WindowState=FormWindowState.Normal;
            fullDeck=Bounds;
            TopMost=true;
            MinimumSize=Size.Empty;
            ClientSize=new Size(452*DeviceDpi/96,356*DeviceDpi/96);
            MaximumSize=MinimumSize=Size;
            Show();Activate();mediaTimer.Start();_=RefreshMedia();
        }else if(!enabled && fullDeck is Rectangle old){
            mediaTimer.Stop();cover=null;artKey=null;sessions=null;
            MaximumSize=Size.Empty;
            MinimumSize=new Size(860,650);
            Bounds=old;TopMost=false;fullDeck=null;
        }
    }
    async Task LibraryFile(bool save,string file){
        if(save){
            using var dlg=new SaveFileDialog {Filter="JSON|*.json",FileName="Gekka-library.json"};
            if(dlg.ShowDialog(this)==DialogResult.OK){
                File.Copy(file,dlg.FileName,true);
                await web.ExecuteScriptAsync("notify('Backup saved')");
            }
        }else{
            using var dlg=new OpenFileDialog {Filter="JSON|*.json"};
            if(dlg.ShowDialog(this)!=DialogResult.OK)return;
            if(new FileInfo(dlg.FileName).Length>4194304)throw new Exception("Backup exceeds 4 MB");
            await web.ExecuteScriptAsync("previewBackup("+JsonSerializer.Serialize(File.ReadAllText(dlg.FileName))+")");
        }
    }
    record MixRequest(string id,int pid,int level);
    async Task Mix(string json){
        var req=JsonSerializer.Deserialize<MixRequest>(json)!;
        using var api=new MMDeviceEnumerator();
        using var d=api.GetDevice(req.id);
        var sessions=d.AudioSessionManager.Sessions;
        var apps=new List<object>();
        for(int i=0;i<sessions.Count;i++){
            using var session=sessions[i];
            int pid=(int)session.GetProcessID;
            if(pid<=0||pid==Environment.ProcessId)continue;
            try{
                using var proc=System.Diagnostics.Process.GetProcessById(pid);
                var volume=session.SimpleAudioVolume;
                if(req.pid==pid&&req.level is >=0 and <=100)volume.Volume=req.level/100f;
                apps.Add(new {pid,name=proc.ProcessName,level=(int)Math.Round(volume.Volume*100)});
            }catch(ArgumentException){}catch(COMException){}
        }
        await web.ExecuteScriptAsync("mixerList("+JsonSerializer.Serialize(req.id)+","+JsonSerializer.Serialize(apps)+")");
    }
}
