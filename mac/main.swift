import Cocoa
import AudioToolbox
import CoreAudio
import WebKit

func property(_ id: AudioObjectID, _ key: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector:key, mScope:scope, mElement:0)
}
func read<T>(_ id: AudioObjectID, _ key: AudioObjectPropertySelector, _ fallback:T, _ scope:AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> T {
    var address = property(id,key,scope), size = UInt32(MemoryLayout<T>.size)
    var value = fallback
    let result = withUnsafeMutableBytes(of:&value) {
        AudioObjectGetPropertyData(id,&address,0,nil,&size,$0.baseAddress!)
    }
    return result == noErr ? value : fallback
}
func label(_ id:AudioObjectID, _ key:AudioObjectPropertySelector) -> String {
    let name:Unmanaged<CFString>? = read(id,key,nil)
    return name?.takeRetainedValue() as String? ?? ""
}
let transports: [UInt32:String] = [
    kAudioDeviceTransportTypeBuiltIn:"Built-in", kAudioDeviceTransportTypeUSB:"USB",
    kAudioDeviceTransportTypeBluetooth:"Bluetooth", kAudioDeviceTransportTypeBluetoothLE:"Bluetooth LE",
    kAudioDeviceTransportTypeDisplayPort:"DisplayPort", kAudioDeviceTransportTypeHDMI:"HDMI",
    kAudioDeviceTransportTypeAirPlay:"AirPlay", kAudioDeviceTransportTypeVirtual:"Virtual",
    kAudioDeviceTransportTypeAggregate:"Aggregate", kAudioDeviceTransportTypeThunderbolt:"Thunderbolt",
    kAudioDeviceTransportTypePCI:"PCI", kAudioDeviceTransportTypeFireWire:"FireWire"
]
let volumeKey = kAudioHardwareServiceDeviceProperty_VirtualMainVolume
func volume(_ id:AudioObjectID) -> Int {
    var address = property(id,volumeKey,kAudioDevicePropertyScopeOutput)
    var settable:DarwinBoolean = false
    guard AudioObjectIsPropertySettable(id,&address,&settable)==noErr, settable.boolValue else {return -1}
    let scalar = read(id,volumeKey,Float32(-1),kAudioDevicePropertyScopeOutput)
    return scalar.isFinite && scalar >= 0 && scalar <= 1 ? Int((scalar*100).rounded()) : -1
}
struct Command:Decodable {
    let id:String, model:Int32, key:Int32, value:Int32, token:Int
}
func execute(_ cmd:Command) -> [String:Any] {
    let id=outputIDs().first { label($0,kAudioDevicePropertyDeviceUID)==cmd.id } ?? 0
    var state=[Int32](repeating:-100,count:8)
    var result:Int32 = -8
    if id != 0 && label(id,kAudioDevicePropertyDeviceUID)==cmd.id {
        if cmd.model==0 && cmd.key==3 && (0...100).contains(cmd.value) && volume(id)>=0 {
            var scalar=Float32(cmd.value)/100
            var address=property(id,volumeKey,kAudioDevicePropertyScopeOutput)
            result=AudioObjectSetPropertyData(id,&address,0,nil,4,&scalar)==noErr ? 1 : -4
        } else if read(id,kAudioDevicePropertyTransportType,UInt32(0))==kAudioDeviceTransportTypeUSB {
            result=gk_run(cmd.model,cmd.key,cmd.value,&state)
        }
    }
    return ["token":cmd.token,"status":result,"state":state]
}
func outputIDs() -> [AudioObjectID] {
    let system = AudioObjectID(kAudioObjectSystemObject)
    var address = property(system,kAudioHardwarePropertyDevices), size:UInt32 = 0
    guard AudioObjectGetPropertyDataSize(system,&address,0,nil,&size) == noErr, size > 0 else { return [] }
    var ids = [AudioObjectID](repeating:0,count:Int(size)/4)
    guard AudioObjectGetPropertyData(system,&address,0,nil,&size,&ids) == noErr else { return [] }
    return ids
}
func playerName(_ pid:pid_t)->String {
    if let title=NSRunningApplication(processIdentifier:pid)?.localizedName {return title}
    var bytes=[CChar](repeating:0,count:256)
    return proc_name(pid,&bytes,UInt32(bytes.count))>0 ? String(cString:bytes) : "Exclusive"
}
func devices() -> [[String:Any]] {
    let system = AudioObjectID(kAudioObjectSystemObject)
    var players=[AudioObjectID:Set<String>]()
    var apps=[AudioObjectID:[[String:Any]]]()
    let playing=busyOutputs { id,pid,name in
        players[id,default:[]].insert(name)
        apps[id,default:[]].append(["pid":pid,"name":name])
    }
    let ids=outputIDs()
    let current = read(system,kAudioHardwarePropertyDefaultOutputDevice,UInt32(0))
    return ids.compactMap { id -> [String:Any]? in
        let out = kAudioDevicePropertyScopeOutput
        var streams = property(id,kAudioDevicePropertyStreams,out)
        var bytes:UInt32 = 0
        guard AudioObjectGetPropertyDataSize(id,&streams,0,nil,&bytes) == noErr, bytes > 0 else { return nil }
        let rate = read(id,kAudioDevicePropertyNominalSampleRate,Double(0))
        let transport = read(id,kAudioDevicePropertyTransportType,UInt32(0))
        let format = read(id,kAudioDevicePropertyStreamFormat,AudioStreamBasicDescription(),out)
        let uid = label(id,kAudioDevicePropertyDeviceUID)
        guard !uid.isEmpty,!uid.hasPrefix("local.gekka.tap.") else {return nil}
        let hog=read(id,kAudioDevicePropertyHogMode,Int32(-1))
        let owner=hog>0 ? playerName(hog) : ""
        var result:[String:Any]=["apps":apps[id] ?? [],"playing":playing.contains(id),"players":(players[id] ?? []).sorted(),"owner":owner,"id":uid,"name":label(id,kAudioObjectPropertyName),
                "volume":volume(id),"maker":label(id,kAudioObjectPropertyManufacturer),
                "transport":transports[transport] ?? "",
                "rate":rate,"channels":format.mChannelsPerFrame,
                "bits":format.mBitsPerChannel,"active":id == current]
        if #available(macOS 14.2,*), hog>0, hog != getpid() {result["exclusivePID"]=hog}
        result.merge(routeInfo(id,uid,transport,bytes)){a,_ in a}
        return result
    }
}
if CommandLine.arguments.contains("--scan") {
    print(String(decoding:try! JSONSerialization.data(withJSONObject:devices()),as:UTF8.self))
    exit(0)
}
// Drag synchronously while AppKit still owns the mouse-down event.
final class TrackerWindow:NSWindow {
    override func sendEvent(_ event:NSEvent) {
        if event.type == .leftMouseDown, let view=contentView {
            let point=event.locationInWindow
            if point.y>=view.bounds.height-32 && point.x>100 && point.x<view.bounds.width-6 {
                if event.clickCount==2 && styleMask.contains(.resizable) {toggleFullScreen(nil)}
                else if !styleMask.contains(.fullScreen) {performDrag(with:event)}
                return
            }
        }
        super.sendEvent(event)
    }
}
class Host:NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window:NSWindow!
    var web:WKWebView!
    let spectrum=Spectrum(),mixer=Spectrum()
    var mix:(MixRequest,Equalization)?
    let nowPlaying=NowPlaying()
    var normalFrame:NSRect?
    var monitorUID=""
    var monitorPID:pid_t=0
    var plan:Equalization?
    var tray:NSStatusItem?
    func applicationWillTerminate(_ notification:Notification){nowPlaying.stop();mixer.stop();spectrum.stop()}
    var previous = ""
    var lastHaptic:TimeInterval = 0
    let usbQueue=DispatchQueue(label:"gekka.device")
    func applicationDidFinishLaunching(_ notification:Notification) {
        let config = WKWebViewConfiguration()
        config.userContentController.add(self,name:"gekka")
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        window = TrackerWindow(contentRect:NSMakeRect(0,0,1100,780),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.appearance = NSAppearance(named:.darkAqua)
        window.title = "Gekka"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.titlebarSeparatorStyle = .none
        for key:NSWindow.ButtonType in [.closeButton,.miniaturizeButton,.zoomButton] {
            window.standardWindowButton(key)?.isHidden=true
        }
        window.backgroundColor = NSColor(red:0.02,green:0.026,blue:0.032,alpha:1)
        window.contentMinSize = NSSize(width:820,height:590)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("Gekka")
        let menu = NSMenu()
        let main = NSMenu()
        menu.addItem(withTitle:"",action:nil,keyEquivalent:"").submenu = main
        main.addItem(withTitle:"Quit Gekka",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit = NSMenu(title:"Edit")
        menu.addItem(withTitle:"",action:nil,keyEquivalent:"").submenu = edit
        for (title,key) in [("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            edit.addItem(withTitle:title,action:Selector(key=="a" ? "selectAll:" : title.lowercased()+":"),keyEquivalent:key)
        }
        NSApp.mainMenu = menu
        installMenu()
        spectrum.onFailure={ [weak self] in self?.endEQ("Audio callback stopped. EQ released.") }
        let folder = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.loadFileURL(folder.appendingPathComponent("index.html"),allowingReadAccessTo:folder)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        let system = AudioObjectID(kAudioObjectSystemObject)
        for selector in [kAudioHardwarePropertyDevices,kAudioHardwarePropertyDefaultOutputDevice] {
            var address = property(system,selector)
            AudioObjectAddPropertyListenerBlock(system,&address,.main) { [weak self] _,_ in
                self?.scan(false)
            }
        }
        Timer.scheduledTimer(withTimeInterval:1,repeats:true) { [weak self] _ in self?.scan(false) }
    }
    func webView(_ webView:WKWebView, decidePolicyFor action:WKNavigationAction, decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        let home=Bundle.main.resourceURL?.appendingPathComponent("web/index.html")
        guard let url=action.request.url, url.isFileURL, url.standardizedFileURL.path==home?.standardizedFileURL.path else {decisionHandler(.cancel);return}
        decisionHandler(.allow)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        if normalFrame != nil {mini(false)}
        mix=nil;mixer.stop();plan=nil;monitorUID=""
        spectrum.stop()
        webView.reload()
    }
    func scan(_ force:Bool) {
        if let plan,!validRoute(plan){monitorUID="";endEQ("off")}
        if let mix,!canMix(mix.0,mix.1){clearMix("Playback changed. App attenuation released.")}
        var list=devices()
        if let mix,let i=list.firstIndex(where:{$0["id"] as? String==mix.0.id}){
            list[i]["mixPID"]=mix.0.pid;list[i]["mixLevel"]=mix.0.level
        }
        guard let data = try? JSONSerialization.data(withJSONObject:list,options:.sortedKeys),
              let json = String(data:data,encoding:.utf8), force || json != previous else {return}
        previous = json
        web.evaluateJavaScript("window.receive(\(json))")
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let s = message.body as? String else {return}
        if s.hasPrefix("rate:"),let request=try? JSONDecoder().decode(RateRequest.self,from:Data(s.dropFirst(5).utf8)){
            changeRate(request)
            return
        }
        if s.hasPrefix("processScope:"){
            let parts=s.dropFirst("processScope:".count).split(separator:":",maxSplits:1)
            guard parts.count==2,let pid=pid_t(parts[0]),pid>0,pid != getpid(),plan==nil else{return}
            monitorPID=pid
            monitorUID=String(parts[1])
            spectrum.show=true
            resumeScope()
            return
        }
        if s.hasPrefix("scope:"){
            monitorPID=0
            monitorUID=String(s.dropFirst(6))
            spectrum.show=(!monitorUID.isEmpty)
            resumeScope()
            return
        }
        if s.hasPrefix("eq:"){
            if s=="eq:off"{endEQ("off")}
            else if let settings=try? JSONDecoder().decode(Equalization.self,from:Data(s.dropFirst(3).utf8)){applyEQ(settings)}
            else{endEQ("Invalid filter settings")}
            return
        }
        if s.hasPrefix("mix:"),let request=try? JSONDecoder().decode(MixRequest.self,from:Data(s.dropFirst(4).utf8)){
            adjustMix(request);scan(true);return
        }
        if s.hasPrefix("media:"){nowPlaying.send(String(s.dropFirst(6)));return}
        if s.hasPrefix("keys:"){configureKeys(s=="keys:on");return}
        if s.hasPrefix("mini:"){mini(s=="mini:on");return}
        if s.hasPrefix("eco:"){spectrum.eco=s=="eco:on";return}
        if s.hasPrefix("library:"){libraryFile(s=="library:save");return}
        switch s {
        case "win:close":window.performClose(nil);return
        case "win:min":window.miniaturize(nil);return
        case "win:full":if normalFrame==nil{window.toggleFullScreen(nil)};return
        case "win:drag":return
        default:break
        }
        if s=="haptic:tick" || s=="haptic:select" {
            let now=ProcessInfo.processInfo.systemUptime
            guard window.isKeyWindow, NSApp.isActive, now-lastHaptic>=0.055 else {return}
            lastHaptic=now
            NSHapticFeedbackManager.defaultPerformer.perform(s=="haptic:tick" ? .alignment : .levelChange, performanceTime:.now)
            return
        }
        if s.hasPrefix("control:"),let command=try? JSONDecoder().decode(Command.self,from:Data(s.dropFirst(8).utf8)){
            usbQueue.async {
                let reply=execute(command)
                guard let data=try? JSONSerialization.data(withJSONObject:reply) else{return}
                DispatchQueue.main.async {
                    self.web.evaluateJavaScript("window.controlReply(\(String(decoding:data,as:UTF8.self)))")
                    if command.model==0 {self.scan(true)}
                }
            }
        } else if s == "scan" {scan(true)}
        else if s == "load" {
            let data = try! JSONEncoder().encode(UserDefaults.standard.string(forKey:"library") ?? "")
            web.evaluateJavaScript("window.restore(\(String(decoding:data,as:UTF8.self)))")
        } else if s.hasPrefix("{") { UserDefaults.standard.set(s,forKey:"library") }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication) -> Bool {true}
}
let app = NSApplication.shared
let host = Host()
app.delegate = host
app.setActivationPolicy(.regular)
app.run()
