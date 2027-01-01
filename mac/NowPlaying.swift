import Cocoa
import WebKit
import ImageIO

// The media session is independent of the selected DAC and any audio tap.
final class NowPlaying {
    private var stream:Process?
    private var command:Process?
    private weak var web:WKWebView?
    private func adapter(_ args:[String])->Process {
        let p=Process(),root=Bundle.main.resourceURL!
        p.executableURL=URL(fileURLWithPath:"/usr/bin/perl")
        p.arguments=[root.appendingPathComponent("mediaremote-adapter.pl").path,
                     root.appendingPathComponent("MediaRemoteAdapter.framework").path]+args
        p.standardError=FileHandle.nullDevice
        return p
    }
    func stop(){
        let old=stream
        stream=nil
        if old?.isRunning==true {old?.terminate()}
    }
    func start(_ web:WKWebView){
        stop()
        self.web=web
        let p=adapter(["stream","--no-diff","--micros","--debounce=120"])
        let pipe=Pipe()
        p.standardOutput=pipe
        stream=p
        do{try p.run()}catch{stream=nil;web.evaluateJavaScript("nowPlaying(null)");return}
        DispatchQueue.global(qos:.utility).async { [weak self] in
            var pending=Data()
            while true {
                let bytes=pipe.fileHandleForReading.availableData
                if bytes.isEmpty {break}
                pending.append(bytes)
                while let index=pending.firstIndex(of:10){
                    let line=pending.prefix(upTo:index)
                    pending.removeSubrange(...index)
                    guard let event=try? JSONSerialization.jsonObject(with:line) as? [String:Any],
                          let info=event["payload"] as? [String:Any] else{continue}
                    let json=Self.track(info)
                    DispatchQueue.main.async {
                        guard let self,self.stream===p else{return}
                        self.web?.evaluateJavaScript("nowPlaying("+json+")")
                    }
                }
                if pending.count>24000000 {break}
            }
            DispatchQueue.main.async {
                guard let self,self.stream===p else{return}
                self.stop()
                self.web?.evaluateJavaScript("nowPlaying(null)")
            }
        }
    }
    static func track(_ info:[String:Any])->String {
        guard let title=info["title"] as? String,!title.isEmpty else{return "null"}
        let bundle=info["bundleIdentifier"] as? String ?? ""
        let source=bundle.lowercased().contains("tidal") ? "TIDAL" : (bundle.split(separator:".").last.map(String.init) ?? "Media")
        let controls=info["supportedCommands"] as? [[String:Any]] ?? []
        let enabled=controls.filter{$0["enabled"] as? Bool==true}.compactMap{$0["id"] as? Int}
        var track:[String:Any]=["title":title,"source":source,"playing":info["playing"] as? Bool ?? false,
            "artist":info["artist"] as? String ?? "","album":info["album"] as? String ?? "",
            "canSeek":enabled.contains(24),"rate":info["playbackRate"] as? Double ?? 1]
        for (field,key) in [("duration","durationMicros"),("position","elapsedTimeMicros"),("stamp","timestampEpochMicros")] {
            if let n=info[key] as? NSNumber {track[field]=n.doubleValue/1000000}
        }
        if let raw=info["artworkData"] as? String,let bytes=Data(base64Encoded:raw),
           let src=CGImageSourceCreateWithData(bytes as CFData,nil),
           let thumb=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceThumbnailMaxPixelSize:240] as CFDictionary),
           let jpeg=NSBitmapImageRep(cgImage:thumb).representation(using:.jpeg,properties:[:]){
            track["art"]="data:image/jpeg;base64,"+jpeg.base64EncodedString()
        }
        guard let data=try? JSONSerialization.data(withJSONObject:track) else{return "null"}
        return String(decoding:data,as:UTF8.self)
    }
    func send(_ action:String){
        guard command?.isRunning != true else{return}
        let args:[String]
        if let id=["previous":5,"playPause":2,"nextTrack":4,"play":0,"pause":1][action]{
            args=["send",String(id)]
        }else if action.hasPrefix("seek:"),let ms=Int(action.dropFirst(5)),(0...604800000).contains(ms){
            args=["seek",String(ms*1000)]
        }else{return}
        let p=adapter(args)
        p.standardOutput=FileHandle.nullDevice
        command=p
        p.terminationHandler={ [weak self] result in
            DispatchQueue.main.async{
                if result.terminationStatus != 0 {self?.web?.evaluateJavaScript("notify('Player declined the command')")}
            }
        }
        do {try p.run()}catch{web?.evaluateJavaScript("notify('Media controls unavailable')")}
    }
}
