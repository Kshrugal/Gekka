using System.Text.Json;
using Windows.Media.Control;
using Windows.Storage.Streams;
using Manager=Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;

sealed partial class GekkaWindow {
    Manager? sessions;
    readonly System.Windows.Forms.Timer mediaTimer=new(){Interval=1500};
    bool fetching;
    string? artKey,cover;
    async Task RefreshMedia(){
        if(fetching||fullDeck==null)return;
        fetching=true;
        try{
            sessions??=await Manager.RequestAsync();
            var player=sessions.GetCurrentSession();
            if(player==null){await web.ExecuteScriptAsync("nowPlaying(null)");return;}
            var info=player.GetPlaybackInfo();
            var pos=player.GetTimelineProperties();
            var meta=await player.TryGetMediaPropertiesAsync();
            var source=player.SourceAppUserModelId;
            var key=JsonSerializer.Serialize(new[]{source,meta.Title,meta.Artist,meta.AlbumTitle});
            if(key!=artKey||cover==null){
                cover=null;artKey=key;
                if(meta.Thumbnail!=null)try{
                    using var stream=await meta.Thumbnail.OpenReadAsync();
                    if(stream.Size is >0 and <5000000){
                        using var reader=new DataReader(stream.GetInputStreamAt(0));
                        uint size=await reader.LoadAsync((uint)stream.Size);
                        var data=new byte[size];reader.ReadBytes(data);
                        using var bytes=new MemoryStream(data);
                        using var image=Image.FromStream(bytes);
                        using var thumb=new Bitmap(image,240,240);
                        using var output=new MemoryStream();
                        thumb.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
                        cover="data:image/jpeg;base64,"+Convert.ToBase64String(output.ToArray());
                    }
                }catch(Exception){cover=null;}
            }
            var track=new {source=source.Contains("tidal",StringComparison.OrdinalIgnoreCase)?"TIDAL":Path.GetFileNameWithoutExtension(source),
                title=meta.Title,artist=meta.Artist,album=meta.AlbumTitle,art=cover,
                duration=pos.EndTime.TotalSeconds,position=pos.Position.TotalSeconds,
                stamp=pos.LastUpdatedTime.ToUnixTimeMilliseconds()/1000.0,rate=info.PlaybackRate??1,
                playing=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
                canSeek=info.Controls.IsPlaybackPositionEnabled};
            if(fullDeck!=null)await web.ExecuteScriptAsync("nowPlaying("+JsonSerializer.Serialize(track)+")");
        }catch(Exception){if(!IsDisposed)await web.ExecuteScriptAsync("nowPlaying(null)");}
        finally{fetching=false;}
    }
    async Task MediaCommand(string action){
        var session=sessions?.GetCurrentSession();
        if(session==null){
            byte key=action switch {"previous"=>0xb1,"nextTrack"=>0xb0,"playPause"=>0xb3,_=>(byte)0};
            if(key!=0){keybd_event(key,0,0,0);keybd_event(key,0,2,0);}
            return;
        }
        bool ok=action switch {
            "previous"=>await session.TrySkipPreviousAsync(),
            "nextTrack"=>await session.TrySkipNextAsync(),
            "playPause"=>await session.TryTogglePlayPauseAsync(),
            "play"=>await session.TryPlayAsync(),
            "pause"=>await session.TryPauseAsync(),
            _ when action.StartsWith("seek:")&&int.TryParse(action[5..],out int ms)&&ms is >=0 and <=604800000
                =>await session.TryChangePlaybackPositionAsync(TimeSpan.FromMilliseconds(ms).Ticks),
            _=>false
        };
        if(!ok)await web.ExecuteScriptAsync("notify('Player declined the command')");
        await RefreshMedia();
    }
}
