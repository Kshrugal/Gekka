import Cocoa
import CoreAudio
import WebKit

struct Equalization:Decodable {
    let id:String,rate:Double,pre:Double,bands:[[Double]]
    func install(_ filter:OpaquePointer)->Bool {
        guard bands.count<=20,bands.allSatisfy({$0.count==4}) else{return false}
        return eq_configure(filter,rate,pre,Int32(bands.count),bands.flatMap{$0}) != 0
    }
}

@available(macOS 14.2,*)
func audioProcess(_ processID:pid_t)->AudioObjectID {
    var addr=property(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyTranslatePIDToProcessObject)
    var pid=processID,result:AudioObjectID=0,size:UInt32=4
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject),&addr,4,&pid,&size,&result)==noErr else{return 0}
    return result
}

func busyOutputs(_ report:((AudioObjectID,pid_t,String)->Void)?=nil)->Set<AudioObjectID> {
    guard #available(macOS 14.2,*) else{return []}
    func list(_ object:AudioObjectID,_ key:AudioObjectPropertySelector,_ scope:AudioObjectPropertyScope=kAudioObjectPropertyScopeGlobal)->[AudioObjectID]{
        var addr=property(object,key,scope),size:UInt32=0
        guard AudioObjectGetPropertyDataSize(object,&addr,0,nil,&size)==noErr,size>0 else{return []}
        var values=[UInt32](repeating:0,count:Int(size)/4)
        guard AudioObjectGetPropertyData(object,&addr,0,nil,&size,&values)==noErr else{return []}
        return values
    }
    var result=Set<AudioObjectID>()
    for process in list(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyProcessObjectList) {
        let pid=read(process,kAudioProcessPropertyPID,Int32(-1))
        if pid==getpid(){continue}
        if read(process,kAudioProcessPropertyIsRunningOutput,UInt32(0))>0 {
            let devices=list(process,kAudioProcessPropertyDevices,kAudioObjectPropertyScopeOutput)
            result.formUnion(devices)
            if let report {
                let name=playerName(pid)
                for id in devices {report(id,pid,name)}
            }
        }
    }
    return result
}

extension Host {
    func eqStatus(_ state:String){
        let msg=String(decoding:try! JSONEncoder().encode(state),as:UTF8.self)
        web.evaluateJavaScript("eqStatus("+msg+")")
    }
    func validRoute(_ plan:Equalization)->Bool {
        let out=read(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyDefaultOutputDevice,UInt32(0))
        return out != 0 && label(out,kAudioDevicePropertyDeviceUID)==plan.id &&
            read(out,kAudioDevicePropertyHogMode,Int32(-1))<=0 &&
            read(out,kAudioDevicePropertyNominalSampleRate,Double(0))==plan.rate
    }
    func resumeScope(){
        guard plan==nil else{return}
        spectrum.stop()
        if !monitorUID.isEmpty && !spectrum.start(monitorUID,web:web,exclusivePID:monitorPID){
            spectrum.stop()
            web.evaluateJavaScript("scopeError()")
        }
    }
    func endEQ(_ reason:String){
        plan=nil
        spectrum.stop()
        eqStatus(reason)
        resumeScope()
    }
    func applyEQ(_ settings:Equalization){
        guard mix==nil else{eqStatus("Release the app mixer before enabling EQ.");return}
        guard validRoute(settings) else{return endEQ("Use the default output in shared mode")}
        if let filter=spectrum.filter,plan?.id==settings.id,plan?.rate==settings.rate {
            guard settings.install(filter) else{return endEQ("Invalid filter or sample rate")}
            plan=settings
            eqStatus("active")
            return
        }
        plan=settings
        eqStatus("waiting")
        // First use an unmuted tap. A permission denial can otherwise silence the route.
        guard spectrum.start(settings.id,web:web,probe:true) else{return endEQ("System audio access unavailable")}
        spectrum.onSignal={ [weak self] in
            guard let self,let p=self.plan else{return}
            guard self.validRoute(p),self.spectrum.start(p.id,web:self.web,eq:p) else{
                self.endEQ("Unable to open shared stereo output")
                return
            }
            self.spectrum.onSignal={ [weak self] in self?.eqStatus("active") }
        }
    }
    func installMenu(){
        let item=NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
        tray=item
        item.button?.image=NSImage(systemSymbolName:"slider.horizontal.3",accessibilityDescription:"Gekka")
        item.button?.toolTip="Gekka"
        let menu=NSMenu()
        for title in ["Show Gekka","Equalizer","Toggle EQ","Volume −","Volume +","Monitor","Quit Gekka"]{
            let row=menu.addItem(withTitle:title,action:#selector(menuAction(_:)),keyEquivalent:"")
            row.target=self
        }
        item.menu=menu
    }
    @objc func menuAction(_ sender:NSMenuItem){
        switch sender.title {
        case "Quit Gekka":NSApp.terminate(nil)
        case "Toggle EQ":web.evaluateJavaScript("quickAction('eq')")
        case "Volume −":web.evaluateJavaScript("quickAction('down')")
        case "Volume +":web.evaluateJavaScript("quickAction('up')")
        default:
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
            web.evaluateJavaScript(sender.title=="Equalizer" ? "quickAction('Equalizer')" : sender.title=="Monitor" ? "quickAction('Monitor')" : "quickAction('Live')")
        }
    }
}
