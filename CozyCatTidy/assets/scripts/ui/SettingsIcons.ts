import { Color, Graphics, Node } from 'cc';
import { createUINode, ensureUITransform } from './UIHelper';

export type SettingsIcon = 'music' | 'effects' | 'pure' | 'Language' | 'Photo' | 'Guide';

// One 84-unit paper seal per row. All marks are drawn once, without fetching
// furniture, room art or character frames just to open the settings sheet.
export function settingsIcon(row: Node, key: SettingsIcon): void {
    const mark = createUINode('Seal_' + key, row);
    ensureUITransform(mark, 84, 84);
    mark.setPosition(-226, 0, 0);
    const g = mark.addComponent(Graphics);
    g.lineJoin = Graphics.LineJoin.ROUND;
    g.lineCap = Graphics.LineCap.ROUND;
    const ink = '#77452E', cream = '#FFF8E4', gold = '#FFC459', coral = '#EB8167';
    const color = (hex: string) => new Color().fromHEX(hex);
    function paint(path: () => void, fill: string, edge = '', width = 3) {
        if (fill) {
            path();
            g.fillColor = color(fill);
            g.fill();
        }
        if (edge) {
            path();
            g.lineWidth = width;
            g.strokeColor = color(edge);
            g.stroke();
        }
    }
    const oval = (x: number, y: number, w: number, h: number, fill: string, edge = '', width = 3) =>
        paint(() => g.ellipse(x, y, w, h), fill, edge, width);
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string, edge = '', width = 3) =>
        paint(() => g.roundRect(x, y, w, h, r), fill, edge, width);
    function shape(fill: string, edge: string, points: number[][], width = 3) {
        paint(() => {
            g.moveTo(points[0][0], points[0][1]);
            for (let i = 1; i < points.length; i++) {
                const [x, y, endX, endY] = points[i];
                if (endX === undefined) g.lineTo(x, y);
                else g.quadraticCurveTo(x, y, endX, endY);
            }
            if (fill) g.close();
        }, fill, edge, width);
    }
    const line = (points: number[][], stroke = ink, width = 2.5) => shape('', stroke, points, width);
    const gleam = (x: number, y: number, r: number) => shape(gold, '#CE8534', [
        [x, y+r], [x+1,y+1,x+r,y], [x+1,y-1,x,y-r], [x-1,y-1,x-r,y], [x-1,y+1,x,y+r],
    ], 1.4);

    oval(0, -2, 41, 41, '#EBD2B1');
    oval(0, 1, 41, 41, cream, '#DCB07F', 1.8);
    oval(0, 1, 36, 36, '#FFEBCB');
    oval(0, -22, 21, 4, '#EAC499');
    switch (key) {
        case 'music':
            shape(coral, ink, [[-11,-13],[-11,14],[-11,18,-7,19],[17,25],[21,26,21,21],
                [21,-6],[15,-6],[15,12],[-5,7],[-5,-13]]);
            line([[-7,15],[16,21]], '#FFD6A7', 2);
            for (const [x,y] of [[-15,-14],[11,-7]]) {
                oval(x, y, 10, 7.8, '#CF604A', ink);
                oval(x, y+1, 7.8, 5.3, coral);
                oval(x-3, y+3, 3, 1.6, '#FFE4BB');
            }
            gleam(-23, 9, 6);
            gleam(24, -17, 4);
            break;
        case 'effects':
            oval(0, -15, 6, 7, '#DC803B', ink);
            shape(gold, ink, [[-21,-10],[-15,-4,-15,3],[-15,16,0,17],[15,16,15,3],
                [15,-4,21,-10],[24,-16,17,-16],[-17,-16],[-24,-16,-21,-10]]);
            line([[-17,-10],[0,-8,17,-10]], '#DA812D', 3);
            line([[-10,1],[-9,6,-6,7]], cream, 3.6);
            for (const side of [-1,1]) {
                shape('#81BEA2', ink, [[0,17],[side*17,32,side*15,16],[side*15,9,0,14]], 2.5);
                line([[side*22,4],[side*26,8]], '#AD673D', 3);
            }
            oval(0, 17, 5, 5, '#A9D6AE', ink, 2.4);
            break;
        case 'pure':
            oval(2, -14, 26, 10, '#AE99BD', ink);
            oval(2, -11, 22, 6, '#E2CBE1');
            shape('#F6AD60', ink, [[-23,1],[-23,15,-20,17],[-10,11],[0,13,9,11],[20,17],
                [23,17,22,1],[30,-15,0,-15],[-30,-15,-23,1]]);
            shape('#FFE8BC', '', [[-20,-5],[0,7,20,-5],[15,-14,0,-13],[-16,-14,-20,-5]]);
            for (const side of [-1,1]) {
                line([[side*6,0],[side*10,-5,side*15,0]], ink, 2.8);
                oval(side*16, -5, 3, 1.9, '#F59C80');
                line([[side*6,10],[side*5,7]], '#C67139', 2.8);
            }
            line([[0,10],[0,6]], '#C67139', 3);
            oval(0,-4,2.6,1.8,ink);
            line([[-9,-12],[-6,-7,-1,-11],[4,-7,8,-12]],cream,5);
            line([[0,20],[7,20],[1,14],[8,14]], '#88638E', 2.6);
            break;
        case 'Language':
            box(-4,-21,8,10,3,gold,ink,2.6);
            box(-15,-25,30,7,3,'#DF9652',ink,2.6);
            line([[15,25],[34,10,19,-8],[9,-19,-12,-14]], ink, 5);
            line([[15,25],[34,10,19,-8],[9,-19,-12,-14]], gold, 2);
            oval(-3,6,20,20,'#81CADA',ink);
            shape('#A8C878','#63865C',[[-20,12],[-15,22,-6,23],[0,18,-6,14],[-3,8,-11,7],
                [-9,-2,-15,2],[-18,8]],1.8);
            shape('#A8C878','#63865C',[[5,14],[12,17,14,7],[15,-2,5,-9],[6,-3,-1,1],[-4,9,5,9]],1.8);
            line([[-15,16],[-12,20,-8,20]],cream,2.8);
            break;
        case 'Photo':
            box(-18,13,12,7,2,coral,ink,2.5);
            box(1,10,17,12,3,'#F5C985',ink);
            box(-27,-19,54,35,7,'#DE7255',ink);
            box(-25,-13,50,27,5,'#FFF2D4');
            box(-25,-14,50,16,4,'#F79B7E');
            box(14,6,7,5,2,gold,ink,1.8);
            oval(-2,-2,14,14,cream,ink);
            oval(-2,-2,9.5,9.5,'#50888C','#583B32',2.3);
            oval(-5,1,3.6,3.6,'#CBF0DF');
            oval(2,-5,1.6,1.6,cream);
            break;
        case 'Guide':
            box(-21,-24,41,47,6,'#A97146',ink);
            box(-18,-21,38,12,5,cream,ink,2.4);
            line([[-12,-17],[16,-17]],'#D5A376',1.8);
            box(-21,-13,41,38,5,'#68B69E',ink);
            line([[-14,-10],[-14,22]],'#367D72',2.5);
            line([[-9,20],[14,20]],'#B0DCC1',2.4);
            shape(coral,ink,[[6,-15],[6,-27],[11,-23],[16,-27],[16,-15]],2);
            shape(gold,ink,[[3,16],[7,9],[15,8],[9,2],[10,-6],[3,-2],[-4,-6],[-3,2],[-9,8],[-1,9]],2.2);
            break;
    }
}
