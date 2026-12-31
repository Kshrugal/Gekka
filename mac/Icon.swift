import AppKit
var ico = Data([0,0,1,0,1,0,0,0,0,0,1,0,32,0])
for n in [16,32,64,128,256,512,1024] {
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
    let context=NSGraphicsContext.current!.cgContext
    context.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
    let bg=NSBezierPath(roundedRect:NSRect(x:55,y:55,width:914,height:914),xRadius:207,yRadius:207)
    NSGradient(starting:NSColor(white:0.075,alpha:1),ending:NSColor(white:0.04,alpha:1))!.draw(in:bg,angle:-90)
    NSColor(red:0.15,green:0.78,blue:1,alpha:1).setFill()
    for (i,count) in [2,4,6,4,2].enumerated() {
        for j in 0..<count {
            let dot=NSRect(x:258+i*110,y:520-count*54+j*108,width:74,height:74)
            NSBezierPath(roundedRect:dot,xRadius:1,yRadius:1).fill()
        }
    }
    let png=rep.representation(using:.png,properties:[:])!
    if n==256 {
        var size=UInt32(png.count).littleEndian
        withUnsafeBytes(of:&size){ico.append(contentsOf:$0)}
        ico.append(contentsOf:[22,0,0,0]);ico.append(png)
        try ico.write(to:URL(fileURLWithPath:"windows/Gekka.ico"))
    }
    for s in [16,32,128,256,512] where n==s || n==s*2 {
        try png.write(to:URL(fileURLWithPath:".build/Gekka.iconset/icon_\(s)x\(s)\(s==n ? "" : "@2x").png"))
    }
}
func block(_ name:String,_ contents:Data)->Data {
    var data=Data(name.utf8)
    var size=UInt32(contents.count+8).bigEndian
    withUnsafeBytes(of:&size){data.append(contentsOf:$0)}
    data.append(contents)
    return data
}
var icons=Data()
for (code,n) in [("icp4",16),("icp5",32),("ic07",128),("ic08",256),("ic09",512),("ic10",1024)] {
    let file=n==1024 ? "512x512@2x" : "\(n)x\(n)"
    icons.append(block(code,try Data(contentsOf:URL(fileURLWithPath:".build/Gekka.iconset/icon_\(file).png"))))
}
try block("icns",icons).write(to:URL(fileURLWithPath:".build/Gekka.icns"))
