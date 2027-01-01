import Cocoa
import Carbon
import CoreAudio
import WebKit

private var shortcuts=[EventHotKeyRef]()
private var handler:EventHandlerRef?
private let keys=["mini","eq","A","B"]
extension Host {
    func configureKeys(_ enabled:Bool){
        for ref in shortcuts {UnregisterEventHotKey(ref)}
        shortcuts.removeAll()
        guard enabled else{return}
        if handler==nil {
            var event=EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
            InstallEventHandler(GetApplicationEventTarget(),{_,evt,context in
                guard let context else{return OSStatus(eventNotHandledErr)}
                var id=EventHotKeyID()
                guard GetEventParameter(evt,EventParamName(kEventParamDirectObject),EventParamType(typeEventHotKeyID),nil,MemoryLayout<EventHotKeyID>.size,nil,&id)==noErr,
                      id.signature==0x47454b4b,id.id<4 else{return OSStatus(eventNotHandledErr)}
                let host=Unmanaged<Host>.fromOpaque(context).takeUnretainedValue()
                host.web.evaluateJavaScript("shortcut('\(keys[Int(id.id)])')")
                return noErr
            },1,&event,Unmanaged.passUnretained(self).toOpaque(),&handler)
        }
        for (i,key) in [kVK_ANSI_G,kVK_ANSI_E,kVK_ANSI_A,kVK_ANSI_B].enumerated(){
            var ref:EventHotKeyRef?
            let id=EventHotKeyID(signature:0x47454b4b,id:UInt32(i))
            guard handler != nil,RegisterEventHotKey(UInt32(key),UInt32(controlKey|optionKey),id,GetApplicationEventTarget(),0,&ref)==noErr,let ref else{
                configureKeys(false);web.evaluateJavaScript("shortcutStatus(false)");return
            }
            shortcuts.append(ref)
        }
    }
    func mini(_ on:Bool){
        if window.styleMask.contains(.fullScreen){
            web.evaluateJavaScript("setCompact(false);notify('Exit full screen first.')")
            return
        }
        if on && normalFrame==nil {
            normalFrame=window.frame
            window.setFrameAutosaveName("")
            window.contentMinSize=NSSize(width:440,height:242)
            window.styleMask.remove(.resizable)
            window.level = .floating
            window.setFrame(NSRect(x:window.frame.minX,y:window.frame.maxY-242,width:440,height:242),display:true)
            window.makeKeyAndOrderFront(nil)
        }else if !on,let frame=normalFrame {
            window.level = .normal
            window.styleMask.insert(.resizable)
            window.contentMinSize=NSSize(width:820,height:590)
            window.setFrame(frame,display:true)
            window.setFrameAutosaveName("Gekka")
            normalFrame=nil
        }
    }
    func media(_ command:String){
        guard let key=["playPause":16,"previous":18,"nextTrack":17][command] else{return}
        for state in [0xa00,0xb00]{
            NSEvent.otherEvent(with:.systemDefined,location:.zero,modifierFlags:NSEvent.ModifierFlags(rawValue:UInt(state)),timestamp:0,windowNumber:0,context:nil,subtype:8,data1:(key<<16)|state,data2:-1)?.cgEvent?.post(tap:.cghidEventTap)
        }
    }
    func libraryFile(_ export:Bool){
        if export {
            let panel=NSSavePanel()
            panel.nameFieldStringValue="Gekka-library.json"
            panel.beginSheetModal(for:window){ response in
                guard response == .OK,let url=panel.url,let data=UserDefaults.standard.string(forKey:"library") else{return}
                do{try data.write(to:url,atomically:true,encoding:.utf8);self.web.evaluateJavaScript("notify('Backup saved')")}
                catch{self.web.evaluateJavaScript("notify('Could not save backup')")}
            }
        }else{
            let panel=NSOpenPanel()
            panel.beginSheetModal(for:window){response in
                guard response == .OK,let url=panel.url else{return}
                guard let size=try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize,size<=4194304,
                      let text=try? String(contentsOf:url,encoding:.utf8),let json=try? JSONEncoder().encode(text) else{
                    self.web.evaluateJavaScript("notify('Cannot read library (4 MB maximum)')");return
                }
                self.web.evaluateJavaScript("previewBackup("+String(decoding:json,as:UTF8.self)+")")
            }
        }
    }
}

struct MixRequest:Decodable {let id:String,pid:pid_t,level:Int}
extension Host {
    func clearMix(_ message:String){
        mix=nil
        mixer.stop()
        web.evaluateJavaScript("mixStatus("+String(decoding:try! JSONEncoder().encode(message),as:UTF8.self)+")")
    }
    func canMix(_ request:MixRequest,_ settings:Equalization)->Bool{
        guard plan==nil,validRoute(settings),request.pid>0,request.pid != getpid(),request.id==settings.id else{return false}
        var present=false
        _=busyOutputs {device,pid,_ in
            if pid==request.pid && label(device,kAudioDevicePropertyDeviceUID)==request.id {present=true}
        }
        return present
    }
    func adjustMix(_ request:MixRequest){
        if request.level==100 {clearMix("App attenuation released");return}
        let out=read(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyDefaultOutputDevice,UInt32(0))
        let rate=read(out,kAudioDevicePropertyNominalSampleRate,Double(0))
        let settings=Equalization(id:request.id,rate:rate,pre:20*log10(Double(max(request.level,1))/100),bands:[])
        guard (1...99).contains(request.level),canMix(request,settings) else{
            web.evaluateJavaScript("mixStatus('Use active shared playback on the default output with EQ off.')");return
        }
        if let current=mix {
            guard current.0.pid==request.pid,current.0.id==request.id,current.1.rate==rate,let filter=mixer.filter,settings.install(filter) else{
                web.evaluateJavaScript("mixStatus('Release the current app or wait for playback first.')");return
            }
            mix=(request,settings)
            web.evaluateJavaScript("mixStatus('App level updated')");return
        }
        mix=(request,settings)
        mixer.onFailure={ [weak self] in self?.clearMix("App mixer released. Check playback and audio access.") }
        guard mixer.start(request.id,web:web,probe:true,mixPID:request.pid) else{return clearMix("App audio unavailable")}
        web.evaluateJavaScript("mixStatus('Waiting for audio…')")
        mixer.onSignal={ [weak self] in
            guard let self else{return}
            guard self.canMix(request,settings),self.mixer.start(request.id,web:self.web,eq:settings,mixPID:request.pid) else{
                return self.clearMix("Cannot open shared app audio")
            }
            self.web.evaluateJavaScript("mixStatus('App attenuation active')")
            self.scan(true)
        }
    }
}
