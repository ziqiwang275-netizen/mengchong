# Editable paper shapes for the gameplay backgrounds. Run from the project root on Windows (PowerShell 7).
# Coordinates are in the 360 x 640 proof. Existing sprites keep their original dimensions and UUIDs.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives,System.Linq,System.Private.Windows.Core,System.Private.Windows.GdiPlus -TypeDefinition (@'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Linq;
using System.IO;

public class TidyPapers : PaperLight {
    Color Ink(string hex) => ColorTranslator.FromHtml("#" + hex);
    void Oval(string hex, float x, float y, float w, float h) {
        using(var b = new SolidBrush(Ink(hex))) g.FillEllipse(b,x,y,w,h);
    }
    void Strip(string hex, float x,float y,float w,float h) {
        using(var b = new SolidBrush(Ink(hex))) g.FillRectangle(b,x,y,w,h);
    }
    void Leaf(string col,int x,int y,int angle,float scale) {
        var saved = g.Save();
        g.TranslateTransform(x,y); g.RotateTransform(angle); g.ScaleTransform(scale,scale);
        using(var shape = new GraphicsPath())
        using(var b = new SolidBrush(Ink(col))) {
            shape.AddBezier(0,0, 7,-26, 28,-28, 42,-25);
            shape.AddBezier(42,-25, 36,-5, 21,3, 0,0);
            g.FillPath(b,shape);
        }
        g.Restore(saved);
    }
    void Cloud(int x,int y,string col) {
        Oval(col,x,y+8,69,16); Oval(col,x+17,y-6,32,29); Oval(col,x+40,y+1,20,20);
    }
    void Awning(string dye) {
        for(int i=-1;i<7;i++){
            var col = i%2 == 0 ? dye : "F9EFDA";
            Oval(col,i*60-30,29,60,52);
            Strip(col,i*60-30,-1,60,55);
        }
    }
    void Ground(string far,string near,int y) {
        Oval(far,-120,y,500,410); Oval(near,-30,y+16,530,380);
    }
    void Scene(string name) {
        // Restrict motifs to the margins. No strokes or speckles behind the play area.
        switch(name) {
            case "store":
            case "bakery":
            case "cafe":
                string wall = name=="store"?"F3E4C9":name=="bakery"?"F6DFD2":"E5E5CF";
                string frame = name=="store"?"EED2AC":name=="bakery"?"EFCBB5":"D4D9BE";
                g.Clear(Ink(wall));
                Oval("F8EEDC",32,98,296,304); Strip("F8EEDC",32,244,296,225);
                Strip(frame,0,463,360,177); Strip("F7DEBF",0,471,360,169);
                if(name=="cafe"){
                    Leaf("C3D1AE",-6,181,-18,1.2f); Leaf("C3D1AE",366,160,185,1.2f);
                    Leaf("D1DAB9",356,172,157,1);
                } else Awning(name=="store"?"EAB59B":"E9AFA8");
                break;
            case "spring":
            case "bathhouse":
                g.Clear(Ink(name=="spring"?"F6E2D7":"F2DEBF"));
                Oval("F1CAB7",282,61,116,116);
                Ground("CFDFD3","BBD9CF",370);
                Leaf("ECB7AE",-6,174,1,0.8f); Leaf("F5C9BA",6,175,-55,0.8f);
                Leaf("F4C4BD",348,430,184,0.68f);
                break;
            case "twilight":
            case "picnic":
                g.Clear(Ink(name=="twilight"?"B7BCCF":"989FC1"));
                Oval("FBE7C4",299,114,46,46);
                Oval(name=="twilight"?"B7BCCF":"989FC1",289,107,41,41);
                Cloud(-12,235,"C1C4D8");
                Ground("969FB6","838DAA",294);
                Strip("DFC1AA",0,485,360,155);
                break;
            case "glasshouse":
                g.Clear(Ink("E0EBD9"));
                Ground("D4DFBD","BFD6AF",390);
                Leaf("ACC9A5",-4,174,-20,1.3f); Leaf("B5CEA8",15,174,40,1);
                Leaf("ABC9A7",365,498,233,1.4f); Leaf("B8D3B1",360,484,145,1.1f);
                break;
            case "market":
            case "fair":
                g.Clear(Ink("D7EBEB"));
                Cloud(-17,126,"F5F5E8");
                Ground("CCDEB7","B7D3AE",386);
                if(name=="market") Awning("F3CC91");
                else {
                    // One large cropped rainbow instead of repeated flags, bulbs and dots.
                    int r=122;
                    foreach(var col in new[]{"EFB7AA","F6D19C","F9E5AF","B6D6BF","ABCBD7","D7EBEB"}){
                        Oval(col,345-r,193-r,2*r,2*r); r-=11;
                    }
                    Strip("D7EBEB",206,193,154,124);
                    Cloud(203,183,"F8F4E7");
                    Cloud(304,183,"F8F4E7");
                }
                break;
        }
    }
    void Worktop(int y,string wood){
        Fade("FFF4C7",wood,124,110,0,y,360,640-y);
        Strip("FFF0C5",0,y,360,3);
        for(int j=0;j<4;j++){
            int top=y+j*43;
            int x=(j%2==0?67:247);
            Strip(wood,0,top+41,360,1.5f);
            Strip(wood,x,top,1,41);
            Stroke("C18556",1.4f,57,x+7,top+13,x+35,top+8,x+40,top+16,x+70,top+9);
            Stroke("FFEFCD",1.7f,174,x-96,top+29,x-58,top+28,x-26,top+32,x-11,top+26);
        }
        SunPatch(y+10,-17,42,29,98);
    }
    void Flower(float x,float y,int r){
        for(int i=0;i<5;i++){
            double a=i*2*Math.PI/5;
            Oval("FFF2D6",x+(float)Math.Sin(a)*r-r*.6f,y+(float)Math.Cos(a)*r-r*.6f,r*1.2f,r*1.2f);
        }
        Oval("F5BE76",x-r*.55f,y-r*.55f,r*1.1f,r*1.1f);
    }
    void Details(string name){
        // The margin accents frame the board. Keep the central field quiet, even on a two-row shelf.
        switch(name){
            case "store":case "bakery":case "cafe":
                Fade("C5835F","FFE6B6",55,0,0,0,360,194);
                Wash("FFFEED",162,133,250,185,227);
                using(var rim=new Pen(Ink("EBD1AA"),4)){
                    g.DrawArc(rim,30,96,300,300,180,180);
                    g.DrawLine(rim,30,246,30,463);g.DrawLine(rim,330,246,330,463);
                }
                Strip("D8A875",0,460,360,9);
                Strip("FFE7AF",0,460,360,2);
                Worktop(469,"ECC594");
                if(name!="cafe"){
                    Sprig(3,72,13,1.46f,"7F9C6C","ACB879");
                    Sprig(351,72,48,1.2f,"87A77A","ABBD87");
                }
                if(name=="bakery") {
                    for(int i=0;i<14;i++) {
                        Strip("F7CEBB",i*28,535,12,102);
                        Strip("FFE1C4",i*28+1,536,2,104);
                    }
                    Strip("FFF2DE",0,534,360,3);
                } else {
                    Sprig(358,461,152,1.1f,"7C9E69","B0BD7C");
                    Flower(345,430,6);
                }
                break;
            case "twilight":case "picnic":
                Fade("535C8D","FFD6BC",86,25,0,0,360,303);
                Wash("FFE2A8",128,330,142,72,75);
                foreach(var p in new[]{(18,151),(33,173),(63,132),(294,150),(341,187)}){
                    Strip("FFF0BC",p.Item1-3,p.Item2-1,6,2);
                    Strip("FFF0BC",p.Item1-1,p.Item2-4,2,8);
                }
                Strip("AB796E",0,479,360,6);
                Worktop(485,"D6A394");
                if(name=="picnic"){
                    for(int i=0;i<12;i++){
                        Fade("BC5A50","E67266",46,48,i*32,490,13,150);
                        if(i<5)Fade("BB6663","CE6663",43,48,0,490+i*32,360,13);
                    }
                }
                break;
            case "spring":case "bathhouse":
                Fade("EC9D8B","FFEDC3",65,0,0,0,360,244);
                if(name=="bathhouse"){
                    for(int i=0;i<6;i++){
                        Strip("969BC0",60*i+1,0,58,80);
                        Strip("CBD0DD",60*i+2,74,56,2);
                    }
                    Flower(28,58,6); Flower(330,58,6);
                    Worktop(499,"D8A173");
                }
                Wash("FFF4CA",151,316,129,95,94);
                Stroke("B87B68",3,169,360,100,322,119,341,145,293,151);
                foreach(var p in new[]{(304,148),(321,144),(330,132),(343,129),(348,110)})
                    Flower(p.Item1,p.Item2,6);
                Fade("84B9B6","FBE8CF",0,155,0,394,360,255);
                Stroke("FFF9DF",2,158,-5,500,30,476,51,493,76,483);
                Stroke("FFF9DF",2,137,307,470,340,453,336,466,372,451);
                break;
            default:
                Fade("77BABD","FFFFDF",62,64,0,0,360,396);
                Wash("FFFFD1",147,56,140,155,126);
                if(name=="glasshouse") {
                    Sprig(2,87,10,1.55f,"618E72","94B271");
                    Sprig(362,97,50,1.4f,"719C6C","9EBC72");
                }
                if(name=="market"){
                    Stroke("BD8065",1.6f,187,-9,110,63,171,243,166,370,107);
                    foreach(var p in new[]{(18,128),(54,141),(304,136),(342,120)}){
                        int x=p.Item1,y=p.Item2;
                        Shape(x%3==0?"E88F75":"82B7A6",208,x-9,y-3,x+9,y-3,x+2,y+16);
                    }
                }
                Fade("A7C372","F6E7B3",42,122,0,404,360,236);
                Sprig(1,514,-133,.82f,"8FAB67","AFC86B");
                Sprig(360,501,96,1.09f,"87A268","ABC772");
                Flower(15,496,6);Flower(339,479,5);
                break;
        }
    }
    public void Export(string path,string name,int width) {
        using(var image = new Bitmap(width,width*16/9)){
            using(g = Graphics.FromImage(image)){
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.ScaleTransform(width/360f,width/360f);
                Scene(name);
                Details(name);
            }
            Grain(image,2);
            using(var opts = new EncoderParameters(1)){
                opts.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,85L);
                image.Save(Path.Combine(path,name+".jpg"),ImageCodecInfo.GetImageEncoders().First(i=>i.MimeType=="image/jpeg"),opts);
            }
        }
    }
}
'@ + (Get-Content -Raw "$PSScriptRoot/../小屏精简/PaperLight.cs"))
$root=(Resolve-Path 'CozyCatTidy/assets/resources/textures').Path
$paper = [TidyPapers]::new()
foreach($name in 'store','bakery','cafe'){ $paper.Export("$root/a2",$name,504) }
foreach($name in 'twilight','spring','market','bathhouse','picnic','glasshouse','fair'){ $paper.Export("$root/a5",$name,540) }
