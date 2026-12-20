// Shared paint primitives. Coordinates are in the small-screen drawing, never Cocos world units.
public class PaperLight {
    protected Graphics g;
    static Color Tint(string col,int alpha) => Color.FromArgb(alpha,ColorTranslator.FromHtml("#"+col));
    protected void Wash(string col,int alpha,float x,float y,float rx,float ry) {
        using(var p=new GraphicsPath()){
            p.AddEllipse(x-rx,y-ry,rx*2,ry*2);
            using(var b=new PathGradientBrush(p)){
                b.CenterColor=Tint(col,alpha);
                b.SurroundColors=new[]{Tint(col,0)};
                g.FillPath(b,p);
            }
        }
    }
    protected void Fade(string from,string to,int a,int z,float x,float y,float w,float h){
        using(var b=new LinearGradientBrush(new PointF(x,y-1),new PointF(x,y+h+1),Tint(from,a),Tint(to,z)))
            g.FillRectangle(b,x,y,w,h);
    }
    protected void Shape(string col,int a,params float[] xy) {
        var pts=new PointF[xy.Length/2];
        for(int i=0;i<pts.Length;i++)pts[i]=new PointF(xy[i*2],xy[i*2+1]);
        using(var b=new SolidBrush(Tint(col,a)))g.FillPolygon(b,pts);
    }
    protected void Stroke(string col,float width,int a,params float[] xy) {
        using(var p=new Pen(Tint(col,a),width)){
            p.StartCap=p.EndCap=LineCap.Round;
            g.DrawBezier(p,xy[0],xy[1],xy[2],xy[3],xy[4],xy[5],xy[6],xy[7]);
        }
    }
    protected void Sprig(float x,float y,float angle,float size,string shade,string light){
        var s=g.Save();g.TranslateTransform(x,y);g.RotateTransform(angle);g.ScaleTransform(size,size);
        Stroke(shade,2,225,0,0,5,9,21,11,25,46);
        for(int i=0;i<6;i++){
            var blade=g.Save();
            g.TranslateTransform(new[]{5,10,16,20,24,25}[i],6+7*i);
            g.RotateTransform(i==5?0:i%2==0?48:-54);
            using(var p=new GraphicsPath())using(var b=new SolidBrush(Tint(i%3==0?shade:light,245))){
                p.AddBezier(0,0,-9,6,-5,16,0,20);
                p.AddBezier(0,20,7,13,9,4,0,0);
                g.FillPath(b,p);
            }
            Stroke("FFF2BC",1,102,0,1,-1,4,0,8,0,13);
            g.Restore(blade);
        }
        g.Restore(s);
    }
    protected void SunPatch(int y,float x,float span,float drift,int a){
        // Broken light from two rows of panes. Leave the centre free for the character.
        for(int r=0;r<2;r++)for(int i=0;i<3;i++){
            float l=x+drift*r+i*span,t=y+r*39;
            Shape("FFFADA",a-r*18,l,t,l+span-4,t,l+span-4+drift,t+35,l+drift,t+35);
        }
    }
    // A very fine, repeatable paper grain for opaque surfaces only.
    protected static void Grain(Bitmap bmp,int strength) {
        var data=bmp.LockBits(new Rectangle(0,0,bmp.Width,bmp.Height),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
        try {
            var random=new Random(17);
            var row=new byte[bmp.Width*4];
            for(int y=0;y<bmp.Height;y++){
                var p=IntPtr.Add(data.Scan0,data.Stride*y);
                System.Runtime.InteropServices.Marshal.Copy(p,row,0,row.Length);
                for(int j=0;j<row.Length;j+=4){
                    int d=random.Next(-strength,strength+1)+random.Next(-2,3);
                    for(int k=j;k<j+3;k++)row[k]=(byte)Math.Clamp(row[k]+d,0,255);
                }
                System.Runtime.InteropServices.Marshal.Copy(row,0,p,row.Length);
            }
        }finally{bmp.UnlockBits(data);}
    }
}
