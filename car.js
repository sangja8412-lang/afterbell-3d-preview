export const chargePort = { x:2.25, y:1.03, z:6.68 };
export const parking = [3.6,7,10.4].flatMap((depth,row) =>
  [1,-1].map((side,index) => ({ spot:row*2+index+1, side, depth, x:1.76*side, z:depth+.16 })));

export function drawTesla(ctx, worldProject, worldPolygon, bay, connection, occupied) {
  const project = (x,y,z) => worldProject(x*bay.side,y,bay.depth+(z-6.42)*.68);
  const polygon = (points,color) => worldPolygon(points.map(([x,y,z]) => [x*bay.side,y,bay.depth+(z-6.42)*.68]),color);
  const { x,y,z } = chargePort;
  const rear = 6.42;
  const front = 10.66;
  const right = 4.35;
  const metal = '#d4dce0';
  const paint = '#eef2f3';
  const glass = '#32444e';

  function line(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach((point,index) => {
      const [px,py] = project(...point);
      if (index === 0) ctx.moveTo(px,py);
      else ctx.lineTo(px,py);
    });
    ctx.stroke();
  }

  polygon([[x-.15,0,rear-.14],[right+.15,0,rear-.14],[right+.15,0,front+.15],[x-.15,0,front+.15]], '#16121bc0');
  for (const wheel of [7.12,9.96]) {
    const [wx,wy] = project(x,.34,wheel);
    const [,rim] = project(x,.66,wheel);
    const radius = Math.max(4,wy-rim);
    ctx.fillStyle = '#161821';
    ctx.beginPath();
    ctx.ellipse(wx,wy,radius*.48,radius,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle = '#a7b2b8';
    ctx.beginPath();
    ctx.ellipse(wx,wy,radius*.23,radius*.56,0,0,Math.PI*2);
    ctx.fill();
  }
  polygon([[x,.42,rear+.12],[x,.4,front-.14],[x,.73,front],[x,1.08,9.1],[x,.99,rear+.06]], '#adbfc8');
  polygon([[x,.99,rear+.06],[right,.99,rear+.06],[right,1.08,9.1],[x,1.08,9.1]], paint);
  polygon([[x,1.08,9.1],[right,1.08,9.1],[right-.13,.75,front],[x+.13,.75,front]], metal);
  polygon([[x+.16,1.02,7.04],[x+.16,1.06,9.55],[x+.34,1.63,8.86],[x+.36,1.64,7.86]], glass);
  polygon([[x+.36,1.64,7.86],[x+.34,1.63,8.86],[right-.34,1.63,8.86],[right-.36,1.64,7.86]], '#24323f');
  polygon([[x+.36,1.64,7.86],[right-.36,1.64,7.86],[right-.18,1.07,7.04],[x+.16,1.02,7.04]], '#455865');
  line([[x+.18,1.04,8.36],[x+.35,1.62,8.36]], '#bac7cf', 1.5);
  polygon([[x+.1,.53,rear],[right-.1,.53,rear],[right,.83,rear],[right-.07,1.01,rear],[x+.07,1.01,rear],[x,.83,rear]], metal);
  line([[x+.05,.88,rear-.01],[x+.43,.84,rear-.01]], '#ff606b', 3);
  line([[right-.05,.88,rear-.01],[right-.43,.84,rear-.01]], '#ff606b', 3);
  const [badgeX,badgeY] = project((x+right)/2,.94,rear-.03);
  ctx.fillStyle = '#414951';
  ctx.font = '700 8px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('TESLA',badgeX,badgeY);
  line([[x+.65,.57,rear],[right-.65,.57,rear]], '#6c7882', 1.5);

  const stand = 4.78;
  polygon([[stand,.03,7.02],[stand+.36,.03,7.02],[stand+.36,1.69,7.02],[stand,1.69,7.02]], '#f3efeb');
  polygon([[stand+.36,.03,7.02],[stand+.36,.03,7.36],[stand+.36,1.69,7.36],[stand+.36,1.69,7.02]], '#9a919c');
  line([[stand+.12,1.36,7.0],[stand+.25,1.36,7.0]], '#e45e68', 4);
  const [portX,portY] = project(x-.025,y,z);
  ctx.fillStyle = connection > 0 ? '#82ffc0' : occupied ? '#ffd18a' : '#32444e';
  ctx.beginPath();
  ctx.arc(portX,portY,connection > 0 ? 4 : 3,0,Math.PI*2);
  ctx.fill();
  if (connection <= 0) return;

  const [plugX,plugY] = project(x-.41*(1-connection),y,z);
  const [startX,startY] = project(stand+.08,.98,6.99);
  const [,floorY] = project(x,0,rear-.25);
  ctx.beginPath();
  ctx.moveTo(startX,startY);
  ctx.bezierCurveTo(startX+10,floorY+13,plugX-5,floorY+12,plugX,plugY);
  ctx.strokeStyle='#10151d';
  ctx.lineWidth=4;
  ctx.stroke();
  ctx.strokeStyle='#8be6bb';
  ctx.lineWidth=1.4;
  ctx.stroke();
}
