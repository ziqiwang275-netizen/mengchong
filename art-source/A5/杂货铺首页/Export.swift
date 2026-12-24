// From cat/: swift art-source/A5/杂货铺首页/Export.swift
import AppKit
let dst = URL(fileURLWithPath:"CozyCatTidy/assets/resources/textures/shopHome")
func sheet(_ name: String, folder: String = "A5/杂货铺首页") -> CGImage {
    let source = URL(fileURLWithPath:"art-source/\(folder)/\(name).png")
    return CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(source as CFURL,nil)!,0,nil)!
}
func export(_ source: CGImage, _ name: String, _ x:Int, _ y:Int, _ w:Int, _ h:Int, _ width:Int, jpg:Bool = false, output:URL = dst) {
    let sub = source.cropping(to:CGRect(x:x,y:y,width:w,height:h))!
    let height = Int((Double(width*h)/Double(w)).rounded())
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:width,pixelsHigh:height,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let ctx = NSGraphicsContext(bitmapImageRep:bitmap)!.cgContext
    // The cat silhouettes interlock with the neighbouring whiskers and yarn.
    func omit(_ left: Int, _ top: Int, _ right: Int, _ bottom: Int) {
        ctx.clear(CGRect(x:left, y:height-bottom, width:right-left, height:bottom-top))
    }
    ctx.interpolationQuality = .high
    ctx.draw(sub, in:CGRect(x:0,y:0,width:width,height:height))
    if name == "sign" { omit(262,0,width,48) }
    if name == "tree" { omit(365,414,width,height) }
    if name == "monstera" { omit(0,0,20,45) }
    if name == "calicoRest" { omit(164,249,width,height) }
    if name == "calicoBlink" { omit(0,0,99,13) }
    // Hinges in exported pixel coordinates. Cut only inside the transparent
    // gaps, keeping a few overlapping pixels at each moving joint.
    if name == "tree" { omit(16,144,112,303) }
    if name == "monstera" { omit(0,0,width,266) }
    if name == "till" { omit(0,0,339,124) }
    if name == "calicoRest" || name == "calicoBlink" { omit(0,185,93,height) }
    if name == "pom" { omit(0,0,9,7) }
    if name == "tigerTail" { omit(83,6,width,height) }
    let data = bitmap.representation(using:jpg ? .jpeg : .png,properties:[.compressionFactor:0.9])!
    try! data.write(to:output.appendingPathComponent(name+(jpg ? ".jpg":".png")))
}
// Replacement poses share two sheets. Keep the old canvas sizes and paw baselines.
let greetings = sheet("paws1", folder:"A7")
let gestures = sheet("paws2", folder:"A7")
let residents = dst.deletingLastPathComponent().appendingPathComponent("a7")
export(greetings,"orangeHi",35,2,558,589,360)
export(greetings,"orangeOffer",657,0,558,593,355)
export(greetings,"cloudHi",41,616,576,608,360)
export(greetings,"milk",658,626,596,596,240,output:residents)
export(gestures,"ride",30,0,596,596,240,output:residents)
export(gestures,"catchPetal",653,0,596,596,240,output:residents)
export(gestures,"wave",47,613,536,617,392)
export(gestures,"blink",674,613,536,617,392)
if CommandLine.arguments.contains("--paws-only") { exit(0) }
let room = sheet("room")
export(room,"room",0,0,1110,1417,1110,jpg:true)
export(room,"boards",0,1150,1110,267,850,jpg:true)
export(room,"plaster",195,626,720,140,600,jpg:true)
let store = sheet("store")
export(store,"counter",32,26,1188,514,840)
export(store,"yarn",960,958,284,204,234)
let hud = sheet("hud")
export(hud,"play",58,27,1138,266,800)
export(hud,"mission",27,303,1200,198,850)
export(hud,"sign",89,503,470,266,320)
export(hud,"pill",598,577,370,160,216)
export(hud,"gear",980,552,206,200,120)
export(hud,"gift",71,780,227,218,142)
export(hud,"map",343,790,264,200,160)
export(hud,"garden",667,775,211,215,140)
export(hud,"fish",959,809,216,173,110)
export(hud,"chair",56,1010,273,216,174)
export(hud,"cat",346,1022,272,208,174)
export(hud,"flag",646,1017,276,203,174)
export(hud,"gem",979,1038,191,171,100)
let pair = sheet("pair")
export(pair,"orangeSit",44,34,538,568,360)
export(pair,"cloudSit",681,34,538,568,360)

// Furnished shop. Keep the matching poses on identical registration points.
let props = sheet("props3")
export(props,"tree",8,264,419,812,384)
export(props,"pendant",442,132,283,362,228)
export(props,"monstera",407,563,349,507,314)
export(props,"cabinet",759,143,486,931,462)
let pets = sheet("pets3")
export(pets,"calicoRest",43,26,590,551,275)
export(pets,"calicoBlink",43,559,590,551,275)
export(pets,"blueNap",723,67,633,393,256)
export(pets,"bluePeek",723,600,633,393,256)
let focus = sheet("focus3")
export(focus,"till",522,107,721,477,520)
export(focus,"braid",4,722,1244,478,880)

// Shop action poses and articulated props
let rug = sheet("rug4")
export(rug,"orangeLean",76,56,552,548,300)
export(rug,"cloudLean",628,56,540,548,294)
export(rug,"orangeLoaf",20,722,593,440,322)
export(rug,"cloudBat",616,704,622,458,330)
let perch = sheet("perch4")
export(perch,"watch",14,12,633,493,224)
export(perch,"reach",14,547,633,565,224)
export(perch,"yawn",744,27,648,474,196)
export(perch,"tuck",732,600,652,442,196)
let jump = sheet("leap4")
export(jump,"crouch",115,153,429,420,174)
export(jump,"rise",657,42,540,520,208)
export(jump,"leap",31,723,600,317,232)
export(jump,"land",713,633,431,581,172)
export(props,"pom",26,419,104,172,96)
export(props,"leaves",407,563,349,301,314)
export(focus,"register",573,107,291,175,210)
export(focus,"brass",866,182,126,99,91)
export(pets,"tigerTail",43,415,199,162,93)
let yarnParts = sheet("store")
export(yarnParts,"spool",960,958,147,147,128)
export(yarnParts,"strand",1095,1065,149,97,126)
