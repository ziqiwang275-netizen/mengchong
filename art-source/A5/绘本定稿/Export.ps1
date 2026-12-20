$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives,System.Runtime.InteropServices,System.Collections,System.Console,System.Linq,System.Private.Windows.Core,System.Private.Windows.GdiPlus -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Linq;
public class Slice {
 public static void Run(string path,string[] files,int rows){
  using(var bm=new Bitmap(path)){
   int threshold=path.EndsWith("fair57.png")?198:106;
   int w=bm.Width,h=bm.Height;var data=bm.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
   byte[] buf=new byte[w*h*4];Marshal.Copy(data.Scan0,buf,0,buf.Length);bm.UnlockBits(data);
   int[] ids=new int[w*h],q=new int[w*h];int id=0;
   var parts=new List<int[]>();
   for(int i=0;i<ids.Length;i++){
    if(ids[i]!=0||buf[i*4+3]<threshold)continue;
    int head=0,end=1,x0=w,y0=h,x1=0,y1=0;ids[i]=++id;q[0]=i;
    while(head<end){int a=q[head++],x=a%w,y=a/w;x0=Math.Min(x,x0);x1=Math.Max(x,x1);y0=Math.Min(y,y0);y1=Math.Max(y,y1);
     for(int j=0;j<4;j++){int b=a+(j==0?1:j==1?-1:j==2?w:-w);
      if(b<0||b>=ids.Length||ids[b]!=0||buf[4*b+3]<threshold||Math.Abs(b%w-x)>1)continue;
      ids[b]=id;q[end++]=b;
     }
    }
    if(end>3500)parts.Add(new int[]{id,x0,y0,x1+1,y1+1,end});
   }
   parts=parts.OrderBy(v=>(v[2]+v[4])*rows/(2*h)*w+(v[1]+v[3])/2).ToList();
   if(parts.Count!=files.Length){foreach(var v in parts)Console.WriteLine(String.Join(",",v));throw new Exception(path+" count="+parts.Count);}
   for(int k=0;k<parts.Count;k++){
    var p=parts[k];int dx=p[3]-p[1],dy=p[4]-p[2];
    // Preserve each existing import rectangle and avoid extra padding around frames.
    bool cases=path.EndsWith("cases57.png"),cake=path.EndsWith("cake57.png");
    int size=rows==1?240:cake&&k==0?528:cases?(k<2?288:550):cake||path.EndsWith("fair57.png")?144:160;
    int height=cake&&k==0?522:cases?(k<2?186:394):size;
    using(var cut=new Bitmap(dx,dy))using(var dest=new Bitmap(size,height)){
     for(int y=0;y<dy;y++)for(int x=0;x<dx;x++){int i=(p[2]+y)*w+p[1]+x;if(ids[i]!=p[0])continue;int t=4*i;cut.SetPixel(x,y,Color.FromArgb(Math.Min(255,(buf[t+3]-threshold)*255/(245-threshold)),buf[t+2],buf[t+1],buf[t]));}
     double z=Math.Min((size-10.0)/dx,(height-10.0)/dy);
     bool fitted=cases||(cake&&k==0);
     int dw=fitted?size:(int)Math.Round(dx*z),dh=fitted?height:(int)Math.Round(dy*z),top=(height-dh)/2;
     using(var g=Graphics.FromImage(dest)){
      g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.Half;
      g.DrawImage(cut,new Rectangle((size-dw)/2,top,dw,dh),new Rectangle(0,0,dx,dy),GraphicsUnit.Pixel);
     }
     Console.WriteLine(System.IO.Path.GetFileName(files[k])+" "+String.Join(",",p.Skip(1).Take(4))+" "+dw+"x"+dh);
     if(files[k]!="skip")dest.Save(files[k],ImageFormat.Png);
    }
   }
  }
 }

}
'@
$tex=(Resolve-Path 'CozyCatTidy/assets/resources/textures').Path
$src=(Resolve-Path 'art-source/A5/绘本定稿').Path
$files=@('tuna_can','pink_can','yarn_ball','milk','paw_cup','fish_bag','matcha_cake','plant','bell','cushion','jam_jar','coffee_pot','candle','book','pudding','gift_box')|ForEach-Object{"$tex/a5/goods_$_.png"}
[Slice]::Run("$src/goods57.png",$files,4)
$files=@('windmill','corn','balloon','carrot','bunny','melon','cookie','icing','strawberry','piping','ding','caramel','prop_undo','prop_magnet','prop_extraSlot','prop_shuffle')|ForEach-Object{"$tex/a5/$_.png"}
[Slice]::Run("$src/fair57.png",$files,4)
[Slice]::Run("$src/perch57.png",@("$tex/a5/tree_orange.png"),1)
$files=@('rainbow','ribbon_case','heat','spoon','knot')|ForEach-Object{"$tex/a5/$_.png"}
[Slice]::Run("$src/cake57.png",$files,2)
$files=@('sky_shelf','leaf_shelf','fair_box','fair_lid')|ForEach-Object{"$tex/a5/$_.png"}
[Slice]::Run("$src/cases57.png",$files,2)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives,System.Runtime.InteropServices,System.Collections,System.Console,System.Linq,System.Private.Windows.Core,System.Private.Windows.GdiPlus -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Linq;
public class Plates {
 static string src,tex;
 static Graphics Canvas(Bitmap b) {
   var g=Graphics.FromImage(b);
   g.InterpolationMode=InterpolationMode.HighQualityBicubic;
   g.PixelOffsetMode=PixelOffsetMode.Half;
   return g;
 }
 static void Save(Bitmap b,string rel) {
   string file=tex+"/"+rel;
   if(!System.IO.File.Exists(file+".meta"))throw new Exception(file);
   if(rel.EndsWith(".png")){b.Save(file,ImageFormat.Png);return;}
   using(var opt=new EncoderParameters(1)){
      opt.Param[0]=new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,89L);
      b.Save(file,ImageCodecInfo.GetImageEncoders().First(c=>c.MimeType=="image/jpeg"),opt);
   }
 }
 static void Vertical(Bitmap b,string name,int x,int y,int w,int h,int veil){
    int width=name.StartsWith("a2")?504:540,height=width*16/9;
    using(var plate=new Bitmap(width,height)){
      using(var g=Canvas(plate)){
        g.DrawImage(b,new Rectangle(0,0,width,height),new Rectangle(x,y,w,h),GraphicsUnit.Pixel);
        using(var wash=new SolidBrush(Color.FromArgb(veil,249,250,249)))g.FillRectangle(wash,0,0,width,height);
      }
      Save(plate,name+".jpg");
    }
 }
 // Project original brushwork onto the fixed 702 x 902 room. A narrow band near
 // the vanishing point is omitted so plank seams do not radiate from the skirting.
 static void Room(int i,string zone,string file,string level,int seam,int depth){
    int ox=i%2*768,top=(int)Math.Round(920*(902-depth)/902.0);
    using(var art=new Bitmap(src+"/rooms"+(i-i%2)+".png"))
    using(var room=new Bitmap(720,920)){
      using(var g=Canvas(room)){
        g.DrawImage(art,new Rectangle(0,0,720,top),new Rectangle(ox+3,0,762,seam),GraphicsUnit.Pixel);
        int floor=seam+(i<4?63:4);
        g.DrawImage(art,new Rectangle(0,top,720,920-top),new Rectangle(ox+3,floor,762,1024-floor),GraphicsUnit.Pixel);
      }
      Save(room,file+".jpg");
      Vertical(room,level,101,0,518,920,i==3?48:82);
      foreach(string style in new[]{"sweet_pink","forest_mint","vintage_gold"})
        Wallpaper(room,i,zone,style,seam,top);
    }
 }
 // Clip the three finish patterns to plaster, shoji paper or low wainscot.
 static bool Arch(double x,double y,int cx,int rx,int cy,int ry){
    double a=(x-cx)/rx,b=Math.Min(0,y-cy)/ry;
    return a*a+b*b < 1.0;
 }
 static bool Paper(int i,double x,double y){
    if(i==0)return x>20&&y>98&&y<609&&!(x<118&&y<215)&&!(y<456&&Arch(x,y,384,232,237,159))&&!(x>134&&x<635&&y>442&&y<476);
    if(i==1){
      if(y<94||y>609)return false;
      foreach(int c in new[]{131,636})
        if((y<453&&Arch(x,y,c,97,207,104))||(Math.Abs(x-c)<108&&y>=442&&y<475))return false;
      return true;
    }
    if(i==2)return y<533&&!(y<501&&Arch(x,y,387,281,213,177))&&!(x>96&&x<679&&y>488&&y<522)&&!(y<256&&((x>94&&x<277)||(x>540&&x<670))&&y<190-Math.Abs(x-184)*0.55);
    if(i==3)return y>545&&y<627;
    if(i==4)return (y>546&&y<620)||(y>144&&y<517&&(x<148||x>623));
    return y>547&&y<621;
 }
 static void Wallpaper(Bitmap room,int i,string zone,string style,int seam,int top){
    int[] w={702,702,702,674,702,700},h={408,408,408,84,407,74},off={164,164,209,-14,133,-6};
    int W=i==4?660:i==3||i==5?624:544,H=i==4?376:i==3?76:i==5?66:308;
    using(var mask=new Bitmap(W,H)){
      for(int v=0;v<H;v++)for(int u=0;u<W;u++){
        double X=360+((u+.5)/W-.5)*w[i]*720/702,Y=460+(((v+.5)/H-.5)*h[i]-off[i])*920/902;
        double x=3+X*762/720,y=Y*seam/top;
        if(!Paper(i,x,y))continue;
        var c=room.GetPixel((int)X,(int)Y);
        // Blend continuously through shadows so the pigment never breaks into speckles.
        double shade=i==3?1:Math.Clamp((c.R+c.G+c.B-365)/240.0,0,1);
        bool pink=style=="sweet_pink",green=style=="forest_mint";
        int ink=pink?0xffcad7:green?0xb4e4cf:0xffda98;
        bool dark=pink? (int)X%68<28 : green? ((int)(X/55)+(int)(Y/55))%2==0 :
           (X+Y)%94<5||(X-Y+940)%94<5;
        int alpha=(int)((dark?174:89)*shade);
        mask.SetPixel(u,v,Color.FromArgb(alpha,ink>>16,(ink>>8)&255,ink&255));
      }
      Save(mask,"a4/"+zone+"_"+style+".png");
    }
 }
 public static void Run(string folder,string textures){
    src=folder;tex=textures;
    Room(0,"shop","a5/awning","a2/store",636,382);
    Room(1,"bakery","a4/bakery","a2/bakery",636,387);
    Room(2,"cafe","a4/cafe","a2/cafe",631,395);
    Room(3,"terrace","a4/terrace","a5/twilight",631,381);
    Room(4,"onsen","a4/onsen","a5/bathhouse",638,387);
    Room(5,"playground","a4/playground","a5/fair",638,392);
    using(var art=new Bitmap(src+"/outdoors57.png")){
      int k=0;
      foreach(string name in new[]{"market","spring","picnic","glasshouse"})
         Vertical(art,"a5/"+name,470*(k++)+4,3,462,826,name=="picnic"?52:82);
    }
 }
}
'@
[Plates]::Run((Resolve-Path 'art-source/A5/绘本定稿').Path,(Resolve-Path 'CozyCatTidy/assets/resources/textures').Path)
