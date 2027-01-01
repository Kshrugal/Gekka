using NAudio.CoreAudioApi;
using NAudio.Wave;

// Keep the last stereo FFT window in RAM, with a single pending UI update.
sealed class Spectrum : IDisposable
{
    MMDevice? endpoint;
    WasapiLoopbackCapture? source;
    readonly short[] ring = new short[8192];
    readonly object gate = new();
    public void Eco(bool enabled)=>refresh.Interval=enabled?70:33;
    readonly System.Windows.Forms.Timer refresh = new() {Interval=33};
    int offset;
    bool fresh, busy;
    readonly Func<string,Task> publish;

    public Spectrum(Func<string,Task> publish) {
        this.publish=publish;
        refresh.Tick+=async (_,_)=>{
            if(busy || source==null)return;
            var frame=new byte[ring.Length*2];
            lock(gate){
                if(!fresh)return;
                int tail=frame.Length-offset*2;
                Buffer.BlockCopy(ring,offset*2,frame,0,tail);
                Buffer.BlockCopy(ring,0,frame,tail,offset*2);
                fresh=false;
            }
            busy=true;
            try {
                await publish($"audioFrame({source.WaveFormat.SampleRate},'{Convert.ToBase64String(frame)}')");
            } catch(InvalidOperationException) { Stop(); }
            finally { busy=false; }
        };
    }

    public async Task Start(string id) {
        Stop();
        if(id.Length==0)return;
        try {
            using var api=new MMDeviceEnumerator();
            endpoint=api.GetDevice(id);
            if(endpoint.DataFlow!=DataFlow.Render)throw new InvalidOperationException();
            var capture=source=new WasapiLoopbackCapture(endpoint);
            var fmt=capture.WaveFormat;
            if(fmt.Encoding!=WaveFormatEncoding.IeeeFloat || fmt.BitsPerSample!=32)
                throw new NotSupportedException();
            capture.DataAvailable+=(_,e)=>{
                lock(gate){
                    if(source!=capture)return;
                    var samples=System.Runtime.InteropServices.MemoryMarshal.Cast<byte,float>(e.Buffer.AsSpan(0,e.BytesRecorded));
                    for(int i=0;i+fmt.Channels<=samples.Length;i+=fmt.Channels){
                        ring[offset]=ConvertSample(samples[i]);
                        ring[offset+1]=ConvertSample(samples[i+(fmt.Channels>1?1:0)]);
                        offset=(offset+2)%ring.Length;
                    }
                    fresh=true;
                }
            };
            capture.RecordingStopped+=async (_,_)=>{
                if(source==capture){Stop();await publish("scopeError()");}
            };
            capture.StartRecording();
            refresh.Start();
        } catch(Exception) { Stop();await publish("scopeError()"); }
    }

    static short ConvertSample(float value)=>(short)Math.Clamp(value*32767,-32767,32767);
    public void Stop(){
        refresh.Stop();
        var old=source;
        lock(gate){
            source=null;
            Array.Clear(ring);
            offset=0;
            fresh=false;
        }
        old?.Dispose();
        endpoint?.Dispose();
        endpoint=null;
    }
    public void Dispose(){Stop();refresh.Dispose();}
}
