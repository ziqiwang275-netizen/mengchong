# Editable room elevations and finishes. Run from the project root with PowerShell 7 on Windows.
# Geometry in 360 x 460 room coordinates. Export at original texture sizes without touching .meta.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives,System.Linq,System.Private.Windows.Core,System.Private.Windows.GdiPlus -TypeDefinition (@'
using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Linq;

public class PaperRooms : PaperLight {
    readonly string output;
    public PaperRooms(string target){output=target;}
    static Color C(string hex) => ColorTranslator.FromHtml("#"+hex);
    void Box(string col,float x,float y,float w,float h) {
        using(var brush=new SolidBrush(C(col)))g.FillRectangle(brush,x,y,w,h);
    }
    void Oval(string col,float x,float y,float w,float h) {
        using(var brush=new SolidBrush(C(col)))g.FillEllipse(brush,x,y,w,h);
    }
    void Line(string col,float w,float x,float y,float u,float v) {
        using(var p=new Pen(C(col),w)){p.StartCap=p.EndCap=LineCap.Round;g.DrawLine(p,x,y,u,v);}
    }
    void Hill(string col,float x,float y,float cx,float cy,float u,float v,float ex,float ey) {
        using(var path=new GraphicsPath())using(var b=new SolidBrush(C(col))){
            path.AddBezier(x,y,cx,cy,u,v,ex,ey);
            path.AddLine(ex,ey,ex,280);path.AddLine(ex,280,x,280);path.CloseFigure();
            g.FillPath(b,path);
        }
    }
    void Cloud(float x,float y,string col="FFFAE9"){
        Oval(col,x,y,65,13);Oval(col,x+12,y-7,20,17);Oval(col,x+24,y-13,27,24);
    }
    void Bloom(float x,float y,float size,string col) {
        for(int j=0;j<5;j++){
            double a=2*Math.PI*j/5-1.57;
            Oval(col,x+size*((float)Math.Cos(a)-0.61f),y+size*((float)Math.Sin(a)-0.61f),size*1.22f,size*1.22f);
        }
        Oval("F6C479",x-size*.46f,y-size*.46f,size*.92f,size*.92f);
    }
    GraphicsPath Arch(float x,float y,float w,float h,float rise) {
        var p=new GraphicsPath();
        p.AddArc(x,y,w,2*rise,180,180);p.AddLine(x+w,y+rise,x+w,y+h);
        p.AddLine(x+w,y+h,x,y+h);p.CloseFigure();return p;
    }
    void Frame(string col,float x,float y,float w,float h,float rise) {
        using(var p=Arch(x,y,w,h,rise))using(var b=new SolidBrush(C(col)))g.FillPath(b,p);
    }
    void Floor(int y,string baseColor,string seam,bool tiled=false) {
        Box(baseColor,0,y,360,460-y);
        if(tiled){
            for(int j=0;j<5;j++)for(int i=0;i<6;i++)
                if((i+j)%2==0)Box(seam,i*60,y+j*44,60,44);
        } else {
            for(int j=0;j<5;j++){
                int t=y+j*44;
                Line(seam,1.5f,0,t,360,t);
                Stroke("FFF2BC",1.5f,128,0,t+2,120,t+2,240,t+2,360,t+2);
                for(int i=0;i<2;i++){
                    int x=i*184+(j%2==0?42:123);
                    Line(seam,1,x,t,x,t+44);
                    Stroke("B37C53",1.3f,38,x+11,t+9,x+84,t+8,x+78,t+15,x+137,t+12);
                    Stroke("FFEBBC",1.6f,95,x-47,t+34,x-15,t+30,x-42,t+23,x-11,t+26);
                }
            }
        }
    }
    void Ledge(int x,int y,int w){
        Fade("9C5731","A36641",68,0,x+3,y+3,w,10);
        Line("995B3B",8,x,y+1,x+w,y+1);
        Line("D18B50",6,x,y-1,x+w,y-1);
        Line("FFDB98",2,x,y-3,x+w,y-3);
    }
    void Casing(int x,int y,int w,int h,int rise) {
        using(var p=Arch(x,y,w,h,rise))
        using(var dark=new Pen(C("A9683F"),2))
        using(var bright=new Pen(C("F7CB8E"),2)){
            g.DrawPath(dark,p);
            using(var q=Arch(x+2,y+2,w-4,h-4,rise-2))g.DrawPath(bright,q);
        }
    }
    void Beam(int x,int y,int w,int h) {
        Fade("F0BC7A","D6925C",255,255,x,y,w,h);
        Line("FFE0A0",2,x,y+1,x+w,y+1);
        Line("AE6844",2,x,y+h-1,x+w,y+h-1);
    }
    void Cottage(int x,int y,float scale,string roof) {
        var state=g.Save();g.TranslateTransform(x,y);g.ScaleTransform(scale,scale);
        Box("FFF4CF",0,0,32,21);Box("EEC68E",20,0,12,21);
        Box("BD8463",23,-10,4,9);
        Shape(roof,255,-4,2,9,-10,25,-10,36,2);
        Shape("FFEFBE",255,0,2,9,-8,19,2);
        Frame("A97760",7,9,6,12,3);
        Box("946C59",23,7,5,6);
        g.Restore(state);
    }
    void Glaze(int x,int y,int w){
        Shape("FFFEEC",50,x+10,y,x+32,y,x+w*.6f,y+138,x+w*.6f-22,y+138);
        Shape("FFFEEC",55,x+40,y,x+45,y,x+w*.6f+13,y+138,x+w*.6f+8,y+138);
    }
    void Canopy(int count,string dye,string darker){
        float w=360f/count;
        for(int i=0;i<count;i++){
            float x=i*w;bool colored=i%2==0;
            string cloth=colored?dye:"FFEFCA";
            Oval("DFB58A",x,10,w,41);
            Oval(colored?darker:"DFA971",x,7,w,40);
            Oval(cloth,x,6,w,38);
            Box(cloth,x,0,w,26);
            Fade("FFFCDF","F4AA6C",82,0,x,0,w,36);
            Stroke("FFF6D6",1.5f,177,x+5,32,x+w*.24f,43,x+w*.76f,43,x+w-5,32);
        }
        Fade("934E3B","934E3B",42,0,0,0,360,12);
    }
    void Pot(float x,float y,float scale){
        var s=g.Save();g.TranslateTransform(x,y);g.ScaleTransform(scale,scale);
        Sprig(-3,-11,149,.50f,"508B73","96B167");
        Sprig(4,-11,211,.45f,"5A8D62","7BA467");
        Shape("C17253",255,-11,-16,11,-16,8,0,-8,0);
        Shape("F8AE75",255,-10,-16,6,-16,3,-1,-7,-1);
        Line("D3895B",6,-10,-16,10,-16);
        Line("FFE6A1",2,-10,-18,10,-18);
        Bloom(-4,-29,4,"FFFADC");
        g.Restore(s);
    }
    void Shop(){
        g.Clear(C("FFE6BC"));
        Fade("D59359","FFDFAD",155,24,0,34,360,209);
        Wash("FFF9E0",236,150,147,207,123);
        foreach(int x in new[]{0,345}){
            Box("B7754D",x,0,15,256);Box("DE9955",x+2,0,11,256);
            Box("FFD48B",x+3,0,2,254);
        }
        Frame("D79252",75,41,209,169,73);
        Casing(75,41,209,169,73);
        var sky=g.Save();
        using(var p=Arch(83,49,193,155,65))g.SetClip(p);
        Fade("89CAE2","FFF5D5",255,255,82,45,198,158);
        Cloud(93,105);Cloud(221,129);
        Hill("B0CBA3",70,161,149,98,178,204,295,133);
        Hill("98BE91",71,190,133,199,229,134,280,174);
        Oval("7FAB82",228,148,23,42);Oval("759D78",245,140,17,53);
        Cottage(200,156,.95f,"D77C5C");
        Cottage(232,167,.75f,"CB8758");
        Hill("B0CA78",70,164,151,141,180,226,293,177);
        Hill("82AC74",86,213,138,196,177,209,301,178);
        Glaze(95,55,200);
        g.Restore(sky);
        Line("BD764B",5,83,111,276,111);
        Line("F6CB88",1.5f,84,110,276,110);
        foreach(int x in new[]{147,212}){
            Line("BA764A",4,x,113,x,201);
            Line("FFDA92",1,x-1,113,x-1,201);
        }
        using(var p=new Pen(C("C1804D"),4))g.DrawArc(p,145,79,69,65,180,180);
        Line("C1804D",3,180,79,180,47);
        Line("C1804D",3,152,91,131,60);Line("C1804D",3,208,91,229,60);
        Ledge(72,207,216);
        Pot(104,203,.96f);
        Beam(0,245,360,20);
        Floor(265,"F5D09B","DFAC79");
        SunPatch(284,22,40,27,94);
        Canopy(7,"EA9077","BE6955");
        Ivy("shop");
    }
    void Ivy(string room) {
        if(room=="cafe"){
            Sprig(82,18,12,1.3f,"537D5E","83A15D");
            Sprig(80,17,-47,.82f,"6A915A","A1B868");
            Sprig(278,22,43,1.1f,"709662","94AE5B");
            return;
        }
        Sprig(8,36,10,.96f,"689362","95A95E");
        Sprig(7,36,-31,.74f,"608E68","9EB765");
        Bloom(12,60,5,"FFF9D5");
    }
    void Atmosphere(string room){
        // One small focal detail per room, away from the default furniture anchors.
        switch(room){
            case "bakery":
                foreach(int x in new[]{23,253}){
                    Casing(x,59,84,148,42);
                    Wash("FFFECC",92,x+45,145,33,66);
                    Ledge(x-2,207,88);
                    Pot(x+(x<100?21:65),202,.73f);
                }
                Canopy(7,"9FC3A3","649884");
                Beam(0,249,360,14);
                SunPatch(292,13,30,32,105);
                break;
            case "cafe":
                Casing(77,22,206,187,51);
                Ledge(71,208,218);
                Wash("FFF1A9",140,226,86,69,68);
                Ivy("cafe");
                Beam(0,218,360,8);Beam(0,249,360,10);
                for(int i=0;i<4;i++){
                    Box("BF8759",i*90+6,228,78,19);
                    Box("EAB780",i*90+8,230,76,17);
                }
                SunPatch(274,0,49,37,91);
                break;
            case "terrace":
                Wash("FFE7A1",95,272,88,62,62);
                foreach(var v in new[]{(34,21),(101,40),(174,46),(250,40),(326,21)}){
                    Wash("FFCC6A",154,v.Item1,v.Item2+10,25,25);
                    Oval("FFF7CA",v.Item1-4,v.Item2+6,8,10);
                }
                foreach(var p in new[]{(42,83),(88,65),(123,115),(229,86),(239,125),(315,97),(72,89)}){
                    Line("FFE6AE",1.4f,p.Item1-2,p.Item2,p.Item1+2,p.Item2);
                    Line("FFF6CC",1.6f,p.Item1,p.Item2-3,p.Item1,p.Item2+3);
                }
                foreach(int x in new[]{8,91,185,278}){
                    for(int i=0;i<4;i++)Oval("FFE0AB",x+7*i,184+2*(i%2),3,3);
                    Line("D1B3B2",2,x+4,193,x+22,193);
                }
                Beam(0,208,360,8);
                Fade("815E72","815E72",92,0,0,266,360,45);
                Wash("FFDD99",72,275,362,115,128);
                Sprig(1,0,14,1.07f,"494C76","5A668A");
                Sprig(358,0,44,.98f,"474A72","565C85");
                break;
            case "onsen":
                Wash("FFE0A4",140,227,97,72,72);
                foreach(int x in new[]{0,287})Fade("F6B476","FFFAD1",72,14,x+5,56,63,160);
                for(int i=0;i<5;i++){
                    Fade("403F72","8E8AB3",147,30,i*72+1,14,70,44);
                    Line("B8B3CF",1.3f,i*72+5,54,i*72+66,54);
                }
                Stroke("916451",3,225,72,61,106,67,99,81,138,91);
                foreach(var p in new[]{(83,67),(97,70),(105,82),(114,77),(123,89),(134,89),(85,79)}){
                    Bloom(p.Item1,p.Item2,6,"F6A8AC");Bloom(p.Item1+2,p.Item2-2,5,"FFE0D1");
                }
                Beam(0,216,360,8);Beam(0,254,360,10);
                SunPatch(274,51,35,34,80);
                break;
            case "playground":
                Wash("FFF8C8",125,81,45,98,107);
                for(int i=0;i<2;i++){
                    int x=i==0?22:308;
                    Oval("7DAE76",x-12,158,35,47);Oval("B3CD73",x+6,176,32,29);
                    Bloom(x+10,189,6,"FFF1C7");Bloom(x+22,198,4,"FED487");
                }
                for(int i=0;i<12;i++){
                    Box("AFB57C",30*i,213,29,45);
                    Box("DFDB9A",30*i+1,214,27,43);
                }
                Beam(0,207,360,9);Beam(0,253,360,9);
                Fade("7CA568","BACC81",130,0,0,262,360,40);
                Sprig(-3,451,-119,.98f,"699D6C","94AF51");
                Sprig(364,459,110,.93f,"6F9C55","91B467");
                Bloom(17,446,6,"FFF3D0");Bloom(343,422,6,"FFF9D5");
                break;
        }
        Wash("FFF5CB",room=="terrace"?29:70,148,327,208,142);
        Fade("AC6947","A66647",0,36,0,367,360,93);
    }
    void Bakery(){
        Fade("ECB881","FFF0CD",255,255,0,0,360,460);
        foreach(int x in new[]{23,253}){
            Frame("CB8757",x,59,84,148,42);
            var clip=g.Save();
            using(var p=Arch(x+6,65,72,136,36))g.SetClip(p);
            Fade("99CFE2","FFF9CB",255,255,x,62,84,146);
            Cloud(x-5,112);
            Hill("CDDAA6",x,164,x+24,159,x+55,188,x+85,160);
            Hill("AEC59B",x,196,x+18,186,x+53,171,x+84,173);
            g.Restore(clip);
            Line("CC8958",4,x+42,63,x+42,203);
            Line("CC8958",4,x+4,108,x+80,108);
            Line("B87549",7,x-3,207,x+87,207);
        }
        Floor(263,"FBE5C3","F5D8AD",true);
    }
    void Cafe(){
        Fade("C1C99F","F6EDC3",255,255,0,0,360,286);
        Frame("A77451",77,22,206,187,51);
        var clip=g.Save();
        using(var p=Arch(84,29,192,172,46))g.SetClip(p);
        Fade("99CED7","FFF2C5",255,255,77,21,208,186);
        Oval("FFDC96",201,61,46,46); Cloud(103,88);
        Hill("B4CDAF",65,127,135,83,239,179,290,113);
        Hill("92B6A3",72,170,154,155,195,98,291,125);
        Cottage(235,145,.65f,"C67451");Cottage(99,152,.58f,"C68157");
        Fade("8DBBB9","CBE3D2",255,255,76,166,213,42);
        Glaze(106,31,168);
        Line("DBEBDE",3,145,181,174,181); Line("DBEBDE",2,204,191,248,191);
        g.Restore(clip);
        foreach(int x in new[]{146,214})Line("AD7D55",5,x,30,x,204);
        Line("AD7D55",5,82,75,278,75);
        Line("95654A",8,72,209,288,209);
        Box("D8AE83",0,219,360,38); Box("BD9067",0,253,360,5);
        Floor(258,"F2D1AA","E9C39D");
    }
    void Terrace(){
        Fade("404975","C7A1B8",255,255,0,0,360,182);
        var sky=g.Save();
        using(var p=new GraphicsPath()){p.AddEllipse(264,57,40,40);g.SetClip(p,CombineMode.Exclude);}
        Oval("FFE7B3",251,64,46,46);g.Restore(sky);
        Cloud(36,107,"9B9FC1");
        Hill("9997BA",-5,152,100,58,216,211,370,121);
        Hill("606F97",-3,179,96,201,255,101,364,161);
        Box("8697BB",0,188,360,34);
        Line("B1BAD4",3,237,197,298,197);
        Line("AFB9D5",2,259,203,284,203);
        using(var p=new Pen(C("595677"),2.6f))g.DrawBezier(p,-2,2,95,61,247,59,362,2);
        foreach(var v in new[]{(34,21),(101,40),(174,46),(250,40),(326,21)}){
            Line("595677",3,v.Item1,v.Item2-2,v.Item1,v.Item2+6);
            Oval("FFE4A4",v.Item1-6,v.Item2+3,12,15);
        }
        Box("8E7992",0,216,360,50);Box("E0AE90",0,208,360,9);
        Box("83657B",0,258,360,8);Floor(266,"D7B5AF","CFA6A3");
    }
    void Onsen(){
        Fade("F6AC9E","FFE7C8",255,255,0,0,360,189);
        Oval("F7A086",205,78,51,51);
        Hill("DAB4B5",12,148,139,176,195,73,345,126);
        Hill("AFADB0",36,126,127,121,171,184,348,136);
        Fade("98C7BF","C6E4C9",255,255,26,164,315,56);
        Line("E7F3DD",3,100,180,150,180); Line("EDF2D9",2,218,202,254,202);
        foreach(int x in new[]{0,287}){
            Box("C58C60",x,44,73,182);Box("FFF0CE",x+5,50,63,166);
            Line("DFAC7A",3,x+36,51,x+36,217);
            for(int i=1;i<=3;i++)Box("DFAC7A",x+5,50+41*i,63,3);
        }
        Box("D29D70",0,217,360,46);Box("BD825E",0,217,360,6);
        Box("BD825E",0,257,360,6);Floor(263,"F5D5A9","EDC89B");
        Box("946849",0,0,360,16);
        for(int i=0;i<5;i++)Box("737CA2",i*72+1,14,70,44);
        Bloom(35,36,9,"F6D7D6");Bloom(325,36,9,"F6D7D6");
    }
    void Playground(){
        Fade("97D4E2","FFFDDA",255,255,0,0,360,207);
        int r=133;
        foreach(string col in new[]{"EEA198","F4BA8B","F6DB92","ACCFAB","9ABFDC"}){
            using(var pen=new Pen(C(col),11))g.DrawArc(pen,185-r,164-r,2*r,2*r,180,180);
            r-=10;
        }
        Cloud(22,135);Cloud(278,126);
        Hill("BDDBA0",-2,159,115,96,204,210,365,146);
        Hill("99C3A0",-2,186,103,236,248,107,365,169);
        Bloom(30,195,7,"FFF3CF"); Bloom(334,191,9,"FFF4D8");
        Box("E9D6A2",0,211,360,50);Box("D1A373",0,208,360,5);
        Box("C19C73",0,257,360,5);Box("CCDB9F",0,262,360,198);
        Oval("B7CF98",-44,380,138,114);Oval("BBD39A",290,400,151,84);
        Bloom(22,428,6,"FFFFDF"); Bloom(331,440,5,"FFF3CE");
    }
    // Match the base paintings, preserving the windows and their fittings.
    void Wall(string room,string finish){
        int x=0,y=0,w=360,h=460;
        switch(room){
            case "shop": x=15;y=45;w=330;h=200;break;
            case "bakery":y=46;h=203;break;
            case "cafe":y=21;h=196;break;
            case "onsen":y=60;h=193;break;
            case "terrace":x=7;y=216;w=346;h=42;break;
            case "playground":x=1;y=216;w=358;h=37;break;
        }
        g.SetClip(new Rectangle(x,y,w,h));
        if(room=="shop"){
            using(var p=Arch(74,40,211,165,73))g.SetClip(p,CombineMode.Exclude);
            g.ExcludeClip(new Rectangle(66,198,226,18));
        }else if(room=="bakery"){
            foreach(int left in new[]{23,253}){
                using(var p=Arch(left-1,58,86,151,43))g.SetClip(p,CombineMode.Exclude);
                g.ExcludeClip(new Rectangle(left-7,201,98,13));
            }
        }else if(room=="cafe"){
            using(var p=Arch(76,21,208,190,53))g.SetClip(p,CombineMode.Exclude);
            g.ExcludeClip(new Rectangle(67,204,226,11));
        }else if(room=="onsen"){
            g.ExcludeClip(new Rectangle(72,49,216,175));
            g.ExcludeClip(new Rectangle(0,216,360,8));
        }
        if(finish=="sweet_pink"){
            Box("FFE4E3",0,0,360,460);
            for(int i=0;i<360;i+=38) Box("F5C9CB",i,0,17,460);
        }else if(finish=="forest_mint"){
            Box("E1F0D9",0,0,360,460);
            for(int i=0;i<14;i++)for(int j=0;j<11;j++)
                if((i+j)%2==1)Box("C3DEC8",28*i,28*j,28,28);
        }else{
            Box("FFEDCC",0,0,360,460);
            for(int i=-10;i<=10;i++){
                Line("EBCB95",2,i*48,0,i*48+460,460);
                Line("EBCB95",2,i*48,0,i*48-460,460);
            }
        }
        Fade("A76B4C","FFE7AF",52,0,x,y,w,h);
        Wash("FFFFDD",78,153,175,193,114);
        if(room=="shop" || room=="cafe")Ivy(room);
    }
    void Export(string file,int width,int height,Action paint,float x=0,float y=0,float w=360,float h=460){
        using(var bmp=new Bitmap(width,height)){
            using(g=Graphics.FromImage(bmp)){
                g.SmoothingMode=SmoothingMode.AntiAlias;
                g.ScaleTransform(width/w,height/h);g.TranslateTransform(-x,-y);paint();
                if(h==460)Atmosphere(Path.GetFileNameWithoutExtension(file));
                else if(h==200)Wash("FFFACD",75,142,94,190,111);
            }
            if(file.EndsWith(".jpg"))Grain(bmp,3);
            string path=Path.Combine(output,file);
            if(!File.Exists(path+".meta"))throw new Exception("Missing original "+file);
            if(file.EndsWith(".png"))bmp.Save(path,ImageFormat.Png);
            else using(var opt=new EncoderParameters(1)){
                opt.Param[0]=new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,87L);
                bmp.Save(path,ImageCodecInfo.GetImageEncoders().First(c=>c.MimeType=="image/jpeg"),opt);
            }
        }
    }
    public void Render(){
        Export("../a5/awning.jpg",720,920,Shop);
        Export("bakery.jpg",720,920,Bakery);Export("cafe.jpg",720,920,Cafe);
        Export("terrace.jpg",720,920,Terrace);Export("onsen.jpg",720,920,Onsen);
        Export("playground.jpg",720,920,Playground);
        // Source rectangles mirror ROOM_ART: 702 x 902 in world space.
        foreach(var a in new[]{("shop",544,308,702,408,164),("bakery",544,308,702,408,164),
          ("cafe",544,308,702,408,209),("onsen",660,376,702,407,133),
          ("terrace",624,76,674,84,-14),("playground",624,66,700,74,-6)})
        foreach(var style in new[]{"sweet_pink","forest_mint","vintage_gold"}){
            float w=a.Item4*360f/702,h=a.Item5*460f/902;
            Export(a.Item1+"_"+style+".png",a.Item2,a.Item3,()=>Wall(a.Item1,style),
                180-w/2,230-h/2-a.Item6*460f/902,w,h);
        }
        Export("cream_tile.jpg",624,372,()=>Floor(0,"FBEED4","F1D8B6",true),0,0,360,200);
        Export("honey_wood.jpg",624,372,()=>{
            Floor(0,"EBBD8E","D39B6B");
            for(int j=0;j<5;j++)for(int i=0;i<3;i++){
                int x=45+136*i+54*(j%2);
                Line("D9A877",1,x,j*44,x,j*44+44);
            }
        },0,0,360,200);
        Export("rose_plush.jpg",624,372,()=>{
            g.Clear(C("F6D6D7"));
            foreach(var pos in new[]{(27,37),(253,64),(117,133),(323,160)})
                Bloom(pos.Item1,pos.Item2,8,"F0BEC4");
        },0,0,360,200);
    }
}
'@ + (Get-Content -Raw "$PSScriptRoot/PaperLight.cs"))
[PaperRooms]::new((Resolve-Path 'CozyCatTidy/assets/resources/textures/a4').Path).Render()
