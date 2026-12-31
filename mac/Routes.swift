import Cocoa
import CoreAudio

private let nominal = kAudioDevicePropertyNominalSampleRate

func rateOptions(_ id:AudioObjectID) -> [Int] {
    var address=property(id,kAudioDevicePropertyAvailableNominalSampleRates), bytes:UInt32=0
    let stride=MemoryLayout<AudioValueRange>.stride
    guard AudioObjectGetPropertyDataSize(id,&address,0,nil,&bytes)==noErr,
          bytes>0, Int(bytes)%stride==0 else{return []}
    var ranges=[AudioValueRange](repeating:AudioValueRange(),count:Int(bytes)/stride)
    guard AudioObjectGetPropertyData(id,&address,0,nil,&bytes,&ranges)==noErr else{return []}
    var choices=Set<Int>()
    for range in ranges.prefix(Int(bytes)/stride) {
        let lo=range.mMinimum, hi=range.mMaximum
        for hz in [8000,11025,16000,22050,24000,32000,44100,48000,88200,96000,176400,192000,352800,384000,705600,768000] where lo<=Double(hz) && Double(hz)<=hi {
            choices.insert(hz)
        }
        for edge in [lo,hi] where edge>=8000 && edge<=768000 && edge.rounded()==edge {
            choices.insert(Int(edge))
        }
    }
    return choices.sorted()
}
func canChangeRate(_ id:AudioObjectID)->Bool {
    var address=property(id,nominal), allowed:DarwinBoolean=false
    return AudioObjectIsPropertySettable(id,&address,&allowed)==noErr && allowed.boolValue
}
func routeInfo(_ id:AudioObjectID, _ uid:String, _ transport:UInt32, _ bytes:UInt32)->[String:Any] {
    let out=kAudioDevicePropertyScopeOutput
    var info:[String:Any]=["rates":rateOptions(id),"rateWritable":canChangeRate(id)]
    var address=property(id,kAudioDevicePropertyStreams,out), size=bytes
    var streams=[AudioStreamID](repeating:0,count:Int(size)/4)
    guard !streams.isEmpty, AudioObjectGetPropertyData(id,&address,0,nil,&size,&streams)==noErr,
          let first=streams.first else{return info}
    let physical=read(first,kAudioStreamPropertyPhysicalFormat,AudioStreamBasicDescription())
    info["physicalRate"]=physical.mSampleRate
    info["physicalBits"]=physical.mBitsPerChannel
    let terminal=read(first,kAudioStreamPropertyTerminalType,UInt32(0))
    if transport==kAudioDeviceTransportTypeBuiltIn {
        let source=read(id,kAudioDevicePropertyDataSource,UInt32(0),out)
        if uid=="BuiltInHeadphoneOutputDevice" || source==0x6864706e || terminal==kAudioStreamTerminalTypeHeadphones {
            info["port"]="jack"
        } else if uid=="BuiltInSpeakerDevice" || terminal==kAudioStreamTerminalTypeSpeaker {
            info["port"]="speakers"
        }
    }
    return info
}
struct RateRequest:Decodable {let id:String, rate:Int}
extension Host {
    func changeRate(_ request:RateRequest) {
        func finish(_ ok:Bool) {
            scan(true)
            web.evaluateJavaScript("rateResult("+String(ok)+")")
        }
        guard let id=outputIDs().first(where:{label($0,kAudioDevicePropertyDeviceUID)==request.id}),
              plan?.id != request.id, !busyOutputs().contains(id),
              read(id,kAudioDevicePropertyHogMode,Int32(-1))<=0,
              canChangeRate(id),rateOptions(id).contains(request.rate) else{return finish(false)}
        var address=property(id,nominal), rate=Double(request.rate)
        guard AudioObjectSetPropertyData(id,&address,0,nil,8,&rate)==noErr else{return finish(false)}
        DispatchQueue.main.asyncAfter(deadline:.now()+0.65){
            finish(label(id,kAudioDevicePropertyDeviceUID)==request.id && read(id,nominal,Double(0))==rate)
        }
    }
}
