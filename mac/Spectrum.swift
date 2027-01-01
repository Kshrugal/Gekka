import Cocoa
import CoreAudio
import WebKit

// A tap copies playback only. Never wait for the display on the audio callback.
private final class Samples {
    let lock = NSLock()
    var ring = [Int16](repeating:0,count:8192)
    var index = 0, fresh = false
    func push(_ input:UnsafePointer<AudioBufferList>) {
        let buffers = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating:input))
        guard let left=buffers.first, let l=left.mData?.assumingMemoryBound(to:Float.self),
              left.mNumberChannels>0, lock.try() else{return}
        defer {lock.unlock()}
        let stride=Int(left.mNumberChannels)
        let right=stride==1 && buffers.count>1 ? buffers[1] : left
        guard let r=right.mData?.assumingMemoryBound(to:Float.self) else{return}
        let count=Int(min(left.mDataByteSize,right.mDataByteSize))/4/stride
        for i in 0..<count {
            let a=l[i*stride], b=r[i*stride+(stride>1 ? 1 : 0)]
            ring[index]=a.isFinite ? Int16(max(-32767,min(32767,a*32767))) : 0
            ring[index+1]=b.isFinite ? Int16(max(-32767,min(32767,b*32767))) : 0
            index=(index+2)&8191
        }
        fresh = count>0
    }
    func frame()->Data? {
        lock.lock()
        defer {lock.unlock()}
        guard fresh else{return nil}
        fresh=false
        let offset=index*2
        return ring.withUnsafeBytes { (bytes:UnsafeRawBufferPointer) in
            var data=Data(bytes[offset...])
            data.append(contentsOf: bytes[..<offset])
            return data
        }
    }
}
final class Spectrum {
    private var tap:AudioObjectID=0, device:AudioObjectID=0
    private var proc:AudioDeviceIOProcID?
    private var timer:Timer?
    private(set) var filter:OpaquePointer?
    var onSignal:(()->Void)?
    var onFailure:(()->Void)?
    var show=false,eco=false
    func stop(){
        onSignal=nil
        timer?.invalidate()
        timer=nil
        if let proc {
            AudioDeviceStop(device,proc)
            AudioDeviceDestroyIOProcID(device,proc)
            self.proc=nil
        }
        if let filter {eq_free(filter);self.filter=nil}
        if device != 0 { AudioHardwareDestroyAggregateDevice(device); device=0 }
        if #available(macOS 14.2,*), tap != 0 { AudioHardwareDestroyProcessTap(tap); tap=0 }
    }
    func start(_ uid:String, web:WKWebView,eq:Equalization?=nil,probe:Bool=false,exclusivePID:pid_t=0,mixPID:pid_t=0)->Bool {
        stop()
        guard #available(macOS 14.2,*) else{return false}
        guard let endpoint=outputIDs().first(where:{label($0,kAudioDevicePropertyDeviceUID)==uid}) else{return false}
        let owner=read(endpoint,kAudioDevicePropertyHogMode,Int32(-1))
        let desc:CATapDescription
        if mixPID>0 {
            guard owner<=0,exclusivePID==0,mixPID != getpid() else{return false}
            let process=audioProcess(mixPID)
            guard process != 0,read(process,kAudioProcessPropertyPID,Int32(-1))==mixPID else{return false}
            desc=CATapDescription(processes:[process],deviceUID:uid,stream:0)
        } else if exclusivePID>0 {
            // Only observe this owner's stream. Never add the DAC as an output or
            // fall back to a global tap when ownership changes.
            guard owner==exclusivePID,eq==nil,!probe else{return false}
            let process=audioProcess(owner)
            guard process != 0,read(process,kAudioProcessPropertyPID,Int32(-1))==owner else{return false}
            desc=CATapDescription(processes:[process],deviceUID:uid,stream:0)
        } else {
            guard owner<=0 else{return false}
            let own=audioProcess(getpid())
            guard eq==nil || own != 0 else{return false}
            desc=CATapDescription(excludingProcesses:own==0 ? []:[own],deviceUID:uid,stream:0)
        }
        desc.isPrivate=true
        desc.muteBehavior = eq==nil ? .unmuted : .mutedWhenTapped
        guard AudioHardwareCreateProcessTap(desc,&tap)==noErr else{return false}
        var config:[String:Any]=[
            kAudioAggregateDeviceNameKey:"Gekka Spectrum",
            kAudioAggregateDeviceUIDKey:"local.gekka.tap."+UUID().uuidString,
            kAudioAggregateDeviceIsPrivateKey:true,
            kAudioAggregateDeviceTapAutoStartKey:true,
            kAudioAggregateDeviceTapListKey:[[kAudioSubTapUIDKey:desc.uuid.uuidString,
                                              kAudioSubTapDriftCompensationKey:true]]
        ]
        if eq != nil {
            config[kAudioAggregateDeviceMainSubDeviceKey]=uid
            config[kAudioAggregateDeviceSubDeviceListKey]=[[kAudioSubDeviceUIDKey:uid]]
        }
        guard AudioHardwareCreateAggregateDevice(config as CFDictionary,&device)==noErr else{return false}
        let fmt=read(device,kAudioDevicePropertyStreamFormat,AudioStreamBasicDescription(),kAudioDevicePropertyScopeInput)
        guard fmt.mSampleRate>0,fmt.mBitsPerChannel==32,fmt.mFormatFlags & kAudioFormatFlagIsFloat != 0 else{return false}
        if let eq {
            let out=read(device,kAudioDevicePropertyStreamFormat,AudioStreamBasicDescription(),kAudioDevicePropertyScopeOutput)
            guard fmt.mChannelsPerFrame==2,out.mChannelsPerFrame==2,out.mSampleRate==eq.rate,fmt.mSampleRate==eq.rate,
                out.mBitsPerChannel==32,out.mFormatFlags & kAudioFormatFlagIsFloat != 0,let f=eq_create() else{return false}
            filter=f
            guard eq.install(f) else{return false}
        }
        let dsp=filter
        let samples=Samples()
        guard AudioDeviceCreateIOProcIDWithBlock(&proc,device,nil,{_,input,_,output,_ in
            if let dsp {
                if eq_render(dsp,input,output) != 0 {samples.push(UnsafePointer(output))}
            } else {samples.push(input)}
        })==noErr,
              AudioDeviceStart(device,proc)==noErr else{return false}
        var verify=exclusivePID>0 && CommandLine.arguments.contains("--check-analyzer")
        var sent=0.0,busy=false,last=ProcessInfo.processInfo.systemUptime
        let start=last
        timer=Timer.scheduledTimer(withTimeInterval:1/30,repeats:true){ [weak self,weak web] _ in
            guard let self,let web else{return}
            let now=ProcessInfo.processInfo.systemUptime
            if probe && now-start>15 {self.onFailure?();return}
            guard let data=samples.frame() else{
                if eq != nil && now-last>1.5 {self.onFailure?()}
                return
            }
            last=now
            if let callback=self.onSignal,(!probe || data.contains(where:{$0 != 0})){
                self.onSignal=nil
                callback()
                return
            }
            guard !busy,self.show,!self.eco || now-sent>=0.06 else{return}
            sent=now
            busy=true
            web.evaluateJavaScript("audioFrame(\(fmt.mSampleRate),'\(data.base64EncodedString())')"){_,_ in
                busy=false
                if verify && now-start>1 && data.contains(where:{$0 != 0}) {
                    verify=false
                    web.evaluateJavaScript("[page,scope.dataset.state,reading?.rate||0,historyFrames.length,levels.some(x=>x>0),engine]"){value,_ in
                        NSLog("Analyzer check %@",String(describing:value))
                    }
                }
            }
        }
        return true
    }
}
