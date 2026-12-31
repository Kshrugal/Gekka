using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using NAudio.CoreAudioApi;

// Equalizer APO watches included files. Only our own endpoint-specific file is written.
static class Equalizer {
    record Plan(string id, double rate, double pre, double[][] bands);
    const string marker="# Gekka managed EQ";
    static readonly string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"EqualizerAPO","config");
    static readonly string file=Path.Combine(folder,"Gekka.txt");
    static bool linked;
    public static string Link(){
        try {
            var config=Path.Combine(folder,"config.txt");
            if(!File.Exists(file)||File.ReadAllText(file).Trim()!=marker)
                return "Enable EQ once to prepare an empty Gekka.txt first.";
            var raw=File.ReadAllBytes(config);
            if(raw.Contains((byte)0))return "Unsupported config encoding. Add the Include line manually.";
            if(File.ReadLines(config).Any(line=>line.Contains("Gekka.txt",StringComparison.OrdinalIgnoreCase)))
                return "Check the existing Gekka.txt entry in config.txt.";
            var backup=config+"."+DateTime.UtcNow.ToString("yyyyMMddHHmmss")+".bak";
            File.Copy(config,backup,false);
            var tmp=Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
            var directive=Encoding.ASCII.GetBytes("\r\nInclude: Gekka.txt\r\n");
            File.WriteAllBytes(tmp,raw.Concat(directive).ToArray());
            if(!File.ReadAllBytes(config).SequenceEqual(raw))return "Configuration changed. Try again.";
            File.Move(tmp,config,true);
            return "linked";
        } catch(Exception){return "Could not link APO. Add Include: Gekka.txt to config.txt manually.";}
    }
    public static string Set(string json) {
        try {
            var off=json=="off";
            var config=Path.Combine(folder,"config.txt");
            if(!File.Exists(config))return "Install Equalizer APO on the playback endpoint first.";
            linked=File.ReadLines(config).Any(line=>Regex.IsMatch(line,@"^\s*Include:\s*Gekka\.txt\s*$",RegexOptions.IgnoreCase));
            if(File.Exists(file)&&!File.ReadAllText(file).StartsWith(marker))return "Gekka.txt already belongs to another configuration.";
            var text=new StringBuilder().AppendLine(marker);
            if(!off&&linked){
                var p=JsonSerializer.Deserialize<Plan>(json)!;
                using var api=new MMDeviceEnumerator();
                using var d=api.GetDefaultAudioEndpoint(DataFlow.Render,Role.Multimedia);
                var suffix=d.ID.Split('.').Last();
                if(d.ID!=p.id||!Guid.TryParse(suffix,out var id))return "Choose the Windows default output first.";
                if(p.pre is >0 or < -60||p.bands.Length>20)return "Invalid EQ settings";
                text.AppendLine($"Device: {id:D}");
                text.AppendLine(FormattableString.Invariant($"Preamp: {p.pre:F2} dB"));
                string[] types={"PK","LSC","HSC"};
                foreach(var b in p.bands){
                    if(b.Length!=4||b[0] is <0 or >2||b[1] is <10 or >22000||b[2] is < -24 or >24||b[3] is <.1 or >20)return "Invalid band";
                    text.AppendLine(FormattableString.Invariant($"Filter: ON {types[(int)b[0]]} Fc {b[1]:F2} Hz Gain {b[2]:F2} dB Q {b[3]:F3}"));
                }
                text.AppendLine("Device: all");
            }
            string tmp=Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
            File.WriteAllText(tmp,text.ToString(),new UTF8Encoding(false));
            File.Move(tmp,file,true);
            if(!linked)return "unlinked";
            return off?"off":"apo";
        } catch(UnauthorizedAccessException){return "Equalizer APO config folder is not writable.";}
          catch(Exception){return "Unable to update Equalizer APO. Check Gekka.txt.";}
    }
}
