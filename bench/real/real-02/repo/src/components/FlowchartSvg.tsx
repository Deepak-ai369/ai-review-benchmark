// Replaces the box-flowchart SVG with deterministic semantic illustrations.
import {useId} from 'react';
import type {Diagram,GlyphKind,SemanticDiagram} from '../types/activeTutor';

type P = {x:number;y:number};
const ink='#314f46', green='#4d865c', blue='#467f9b', amber='#a77a30', paper='#fcfaf1';

function Glyph({kind,label}:{kind:GlyphKind;label:string}) {
  const common={stroke:ink,strokeWidth:2.2,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,fill:'none'};
  let art;
  switch(kind){
    case 'leaf': art=<g stroke={green}><path d="M-35 24C-53-18-8-43 42-40C41 9 6 44-35 24Z" fill="#dce9b8"/><path d="M-44 39Q-3 4 35-34M-18 18Q-25-2-17-15M2 1Q3-18 15-29M-8 9Q15 16 28 0"/><path d="M-32 20C-45-10-8-35 36-36" opacity=".45" strokeWidth="1"/></g>;break;
    case 'plant': art=<g stroke={green}><path d="M-39 28Q0 22 40 28M0 28Q-2-10 2-37M0 4Q-24-9-34-23M0-9Q20-21 35-32"/><path d="M-34-23Q-4-35-1 1Q-29 4-34-23Z M35-32Q39-1 1-9Q9-32 35-32Z M2-37Q-20-49-9-16Q11-15 2-37Z" fill="#c9dfa8"/><path d="M0 28L-10 43M0 28L12 43M-4 32L-24 40M7 35L28 43" stroke="#9d7750"/></g>;break;
    case 'root': art=<g stroke="#a07b50"><path d="M-38-24Q1-31 38-24"/><path d="M0-40Q4-11 0 36M0-12Q-17 1-30 23M1 0Q20 10 31 33M-14 8L-24 5M-21 14L-38 20M17 12L36 12M24 22L40 28M0 18L-11 30" strokeWidth="3"/></g>;break;
    case 'sun': art=<g stroke={amber}><circle r="25" fill="#f9e5a2"/>{Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return <path key={i} d={`M${32*Math.cos(a)} ${32*Math.sin(a)}L${43*Math.cos(a+.025)} ${43*Math.sin(a+.025)}`}/>;})}<path d="M-18-10Q-6-24 9-19" strokeWidth="1" opacity=".6"/></g>;break;
    case 'water': art=<g stroke={blue}><path d="M0-42C-9-19-32 1-29 16C-24 46 26 43 30 15C33-2 11-21 0-42Z" fill="#c5e4ee"/><path d="M-17 9Q-22 23-7 28" stroke="#f8ffff" strokeWidth="4"/></g>;break;
    case 'gas': art=<g stroke={blue}><path d="M-38 22C-53 15-49-6-33-10C-30-35 4-42 17-22C42-28 55 4 39 20Z" fill="#e0edf0"/>{[[-19,1],[4,-16],[23,8]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill={blue} stroke="none"/>)}</g>;break;
    case 'oxygen': art=<g stroke={blue}><circle cx="-18" cy="3" r="19" fill="#dce9ed"/><circle cx="18" cy="3" r="19" fill="#dce9ed"/><path d="M-30-3Q-24-13-16-12M8-4Q16-14 23-10" stroke="#fff"/></g>;break;
    case 'chloroplast': art=<g stroke={green}><ellipse rx="43" ry="29" fill="#dce9b8"/><ellipse rx="38" ry="24" strokeWidth="1"/>{[-23,0,23].map((x,i)=><g key={i} fill="#8bbd78">{[-12,-5,2,9].map(y=><rect key={y} x={x-8} y={y} width="16" height="5" rx="2" strokeWidth="1.2"/>)}</g>)}<path d="M-15 0H-8M8 0H15"/></g>;break;
    case 'sugar': art=<g stroke={amber}><path d="M0-36L31-18L31 18L0 36L-31 18L-31-18Z" fill="#f5e0ae"/><path d="M0-36L0-44M31-18L41-24M31 18L41 24M-31 18L-41 24M-31-18L-41-24"/><circle r="5" fill="#fff4d8"/></g>;break;
    case 'battery': art=<g><rect x="-25" y="-34" width="50" height="73" rx="5" fill="#dce7d9"/><path d="M-9-34V-42H9V-34M-24 0H24M-8-17H8M0-25V-9M-8 20H8"/><path d="M-20-30L-19 35" strokeWidth="1" opacity=".5"/></g>;break;
    case 'bulb': art=<g stroke={amber}><path d="M-15 22C-17 10-31 1-31-17C-31-53 31-53 31-17C31 1 17 10 15 22Z" fill="#f9e6a6"/><path d="M-15 22H15L12 36H-12ZM-11 27L13 31M-6 39H6" stroke={ink} fill="#d1d8d8"/><path d="M-6 22L-13-13L-5-20L3-12L12-20L6 22"/><path d="M-41-26L-49-31M41-26L49-31M-41-4H-50M41-4H50"/></g>;break;
    case 'switch': art=<g><path d="M-45 12H-25M25 12H45M-25 12L20-22"/><circle cx="-25" cy="12" r="4" fill={paper}/><circle cx="25" cy="12" r="4" fill={paper}/></g>;break;
    case 'resistor': art=<g><path d="M-48 0H-30L-23-13L-12 13L0-13L12 13L23-13L30 0H48" strokeWidth="3"/></g>;break;
    case 'cell': art=<g stroke={green}><path d="M-43 0C-45-31-7-41 25-27C52-14 49 24 17 32C-18 42-43 25-43 0Z" fill="#e1ecd2"/><ellipse rx="17" ry="13" fill="#a9c8a4"/>{[-1,1].map(s=><path key={s} d={`M${s*24} -13q-9 6 0 13t0 13`} strokeWidth="3"/>)}</g>;break;
    case 'nucleus': art=<g stroke="#71638f"><ellipse rx="39" ry="34" fill="#e6ddef"/><ellipse rx="34" ry="29"/><path d="M-24-12Q-8-30 7-6T24 18M-25 12Q-8-9 0 15T21-15"/><circle r="9" fill="#aa95c7"/></g>;break;
    case 'heart': art=<g stroke="#9b5355"><path d="M0 35C-20 19-48-5-35-25C-25-42-5-33 0-21C11-38 33-39 40-19C47 1 18 27 0 35Z" fill="#edc3bd"/><path d="M-2-21Q-10 1 4 28M-28 0Q-12-8-4 3M11-10Q20 4 30 5"/></g>;break;
    case 'lungs': art=<g stroke="#986b73"><path d="M-7-14C-18-38-37-22-42 12C-46 35-16 35-9 18Z M7-14C18-38 37-22 42 12C46 35 16 35 9 18Z" fill="#edc9c8"/><path d="M0-44V-6L-23 10M0-6L23 10M-13 2L-24-7M13 2L24-7" strokeWidth="4"/></g>;break;
    case 'brain': art=<g stroke="#897498"><path d="M0-28C-13-48-35-34-32-21C-54-12-41 11-31 13C-32 35-8 39 0 23C8 39 32 35 31 13C49 10 47-18 32-21C35-37 13-47 0-28Z" fill="#e4d8ec"/><path d="M0-28V23M-30-21Q-9-26-14-9M-37 2Q-15-3-14 15M30-21Q9-26 14-9M37 2Q15-3 14 15"/></g>;break;
    case 'gear': art=<g><path d={Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;const r=i%4===0||i%4===3?31:42;return `${i?'L':'M'}${(r*Math.cos(a)).toFixed(1)} ${(r*Math.sin(a)).toFixed(1)}`;}).join(' ')+'Z'} fill="#d8e0d9"/><circle r="14" fill={paper}/></g>;break;
    case 'chip': case 'memory': art=<g><rect x="-30" y="-30" width="60" height="60" rx="5" fill="#cbded3"/><rect x="-15" y="-15" width="30" height="30" fill="#83ac9a"/>{[-21,-7,7,21].map(x=><path key={x} d={`M${x} -30v-12M${x} 30v12M-30 ${x}h-12M30 ${x}h12`}/>)}</g>;break;
    case 'computer': art=<g><rect x="-43" y="-34" width="86" height="60" rx="5" fill="#d5e4e6"/><rect x="-36" y="-27" width="72" height="43" rx="2" fill="#eef4f2"/><path d="M-10 26V37H-25M10 26V37H25M-25 37H25M-20-9L-27-3L-20 3M20-9L27-3L20 3M-4 9L4-15"/></g>;break;
    case 'server': art=<g>{[-28,-6,16].map(y=><g key={y}><rect x="-37" y={y} width="74" height="19" rx="4" fill="#d4e3db"/><circle cx="-26" cy={y+9.5} r="2" fill={green}/><path d={`M12 ${y+9}h15`}/></g>)}</g>;break;
    case 'database': art=<g><path d="M-33-26V27C-33 46 33 46 33 27V-26Z" fill="#d6e4e8"/><ellipse cy="-26" rx="33" ry="12" fill="#ecf3f4"/><path d="M-33-8C-33 9 33 9 33-8M-33 9C-33 26 33 26 33 9"/></g>;break;
    case 'cloud': art=<path d="M-37 22C-56 16-49-10-31-10C-31-37 8-43 18-21C44-27 57 11 36 22Z" fill="#e3ebee"/>;break;
    case 'person': art=<g><circle cy="-25" r="15" fill="#eed9bd"/><path d="M-24 40L-17 0Q0-13 17 0L24 40M-17 3L-38 23M17 3L38 23M0 12V40" fill="#cbded1"/></g>;break;
    case 'book': art=<g><path d="M0-25Q-22-38-43-28V28Q-20 19 0 35Q20 19 43 28V-28Q22-38 0-25Z" fill="#f3e3c5"/><path d="M0-25V35M-33-12Q-20-16-9-8M-33 1Q-20-3-9 5M9-8Q20-16 33-12M9 5Q20-3 33 1"/></g>;break;
    case 'code': art=<g><path d="M-22-22L-44 0L-22 22M22-22L44 0L22 22M-10 32L10-32" strokeWidth="4" stroke={blue}/></g>;break;
    case 'decision': art=<path d="M0-39L43 0L0 39L-43 0Z" fill="#f5e4b8"/>;break;
    case 'network': art=<g><path d="M-32-23L28-28L39 24L-18 33Z M-32-23L39 24M28-28L-18 33"/>{[[-32,-23],[28,-28],[39,24],[-18,33]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="9" fill="#cee1d3"/>)}</g>;break;
    case 'magnet': art=<g><path d="M-34-34V7C-34 44 34 44 34 7V-34H14V7C14 17-14 17-14 7V-34Z" fill="#d8dcd9"/><path d="M-34-34H-14V-9H-34Z" fill="#d58d80"/><path d="M14-34H34V-9H14Z" fill="#90bbd4"/><text x="-24" y="-17" fill={ink} stroke="none" textAnchor="middle" fontSize="11">N</text><text x="24" y="-17" fill={ink} stroke="none" textAnchor="middle" fontSize="11">S</text></g>;break;
    case 'wave': art=<g><path d="M-48 0H48" strokeDasharray="3 4" opacity=".5"/><path d="M-48 0Q-36-56-24 0T0 0T24 0T48 0" stroke={blue} strokeWidth="3"/></g>;break;
    case 'atom': art=<g><ellipse rx="44" ry="15" transform="rotate(-35)"/><ellipse rx="44" ry="15" transform="rotate(35)"/><ellipse rx="15" ry="44"/><circle r="9" fill="#e2bc80"/><circle cx="33" cy="-23" r="4" fill={blue}/></g>;break;
    case 'formula': case 'text': art=<g><path d="M-40 21Q0 25 40 21" stroke={amber} strokeWidth="1.6"/><text y="2" textAnchor="middle" fontSize="22" fontWeight="500" fill={ink} stroke="none">{kind==='formula'?'ƒ(x)':'Aa'}</text></g>;break;
    default: art=<g><path d="M-32-22L6-40L36-22L36 23L-3 42L-32 23Z" fill="#dde6d8"/><path d="M-32-22L-3-5L36-22M-3-5V42"/></g>;
  }
  return <g {...common}><title>{label}</title>{art}</g>;
}
function wrap(s:string,max:number):string[]{
  const out:string[]=[];let current='';
  for(const word of s.split(/\s+/u)){
    const chars=Array.from(word);if(chars.length>max){if(current){out.push(current);current='';}while(chars.length>max)out.push(chars.splice(0,max).join(''));current=chars.join('');continue;}
    if(current&&Array.from(current+' '+word).length>max){out.push(current);current=word;}else current+=(current?' ':'')+word;
  }
  if(current)out.push(current);return out;
}
function Label({value,x,y,size=18,max=17,anchor='middle',color=ink,halo=false}:{value:string;x:number;y:number;size?:number;max?:number;anchor?:'middle'|'start';color?:string;halo?:boolean}){
  return <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={color} stroke={halo?paper:undefined} strokeWidth={halo?5:undefined} strokeLinejoin="round" paintOrder="stroke" fontWeight={500}>{wrap(value,max).map((line,i)=><tspan key={i} x={x} dy={i?size*1.13:0}>{line}</tspan>)}</text>;
}
// A single long word (System.out.println) used to be chopped mid-word by wrap().
// Pick a type size and wrap width from the longest word instead, so it stays whole.
function fit(value:string,base=20){
  const longest=Math.max(...value.split(/\s+/u).map(w=>Array.from(w).length),1);
  const size=longest>19?16:longest>15?17:base;
  return {size,max:Math.max(12,Math.min(longest,21))};
}
function layout(d:SemanticDiagram):{width:number;height:number;positions:P[]}{
  const n=d.nodes.length;
  if(d.layout==='sequence')return {width:440,height:n*150+10,positions:d.nodes.map((_,i)=>({x:105,y:70+i*150}))};
  if(d.layout==='compare')return {width:500,height:230,positions:[{x:135,y:76},{x:365,y:76}]};
  if(d.layout==='cycle')return {width:560,height:430,positions:n===3?[{x:280,y:70},{x:430,y:270},{x:130,y:270}]:[{x:125,y:70},{x:435,y:70},{x:435,y:270},{x:125,y:270}]};
  if(n===2)return {width:560,height:250,positions:[{x:375,y:100},{x:145,y:100}]};
  const satellites=n===3?[{x:118,y:76},{x:562,y:76}]:n===4?[{x:118,y:76},{x:562,y:76},{x:118,y:424}]:[{x:118,y:76},{x:562,y:76},{x:118,y:424},{x:562,y:424}];
  return {width:680,height:n===3?400:590,positions:[{x:340,y:n===3?238:250},...satellites]};
}
function edgeGeometry(a:P,b:P,vertical:boolean){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const pad=vertical?50:Math.min(83/Math.max(Math.abs(ux),.01),74/Math.max(Math.abs(uy),.01),len*.34);
  const start={x:a.x+ux*pad,y:a.y+uy*pad},end={x:b.x-ux*pad,y:b.y-uy*pad};
  const bend=vertical?2:5,m={x:(start.x+end.x)/2-uy*bend,y:(start.y+end.y)/2+ux*bend};
  return {path:`M${start.x} ${start.y}Q${m.x} ${m.y} ${end.x} ${end.y}`,label:vertical?{x:m.x+18,y:m.y+5}:{x:m.x-uy*22,y:m.y+ux*22-6}};
}

export function FlowchartSvg({diagram}:{diagram:Diagram}){
  const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');const arrow=`arrow-${uid}`;
  let width=560,height=330,content;
  if(diagram.layout==='plot'){
    const d=diagram, xs=d.points.map(p=>p[0]),ys=d.points.map(p=>p[1]);
    let xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
    if(xmin===xmax){xmin-=1;xmax+=1;}if(ymin===ymax){ymin-=1;ymax+=1;}
    const X=(x:number)=>78+(x-xmin)/(xmax-xmin)*424,Y=(y:number)=>250-(y-ymin)/(ymax-ymin)*207;
    const ticks=Array.from({length:5},(_,i)=>i/4),fmt=(v:number)=>Number(v.toPrecision(3)).toString();
    content=<g><path d="M78 35V250H515" stroke={ink} fill="none" strokeWidth="2"/>{ticks.map(t=>{const x=78+t*424,y=250-t*207;return <g key={t}><path d={`M${x} 250V43M78 ${y}H502`} stroke="#d9ded4" strokeWidth="1"/><text x={x} y="271" textAnchor="middle" fill={ink} fontSize="13">{fmt(xmin+t*(xmax-xmin))}</text><text x="68" y={y+4} textAnchor="end" fill={ink} fontSize="13">{fmt(ymin+t*(ymax-ymin))}</text></g>;})}<Label value={d.xLabel} x={290} y={301} size={16} max={30}/><g transform="translate(19 150) rotate(-90)"><Label value={d.yLabel} x={0} y={0} size={16} max={30}/></g>{d.mode==='line'&&<polyline points={d.points.map(([x,y])=>`${X(x)},${Y(y)}`).join(' ')} fill="none" stroke={green} strokeWidth="3" strokeLinejoin="round"/>}{d.points.map(([x,y],i)=><circle key={i} cx={X(x)} cy={Y(y)} r="3.8" fill={green} stroke={paper} strokeWidth="1"/>)}</g>;
  }else if(diagram.layout==='circuit'){
    const d=diagram;content=<g stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M100 149V65H235M325 65H460V128M460 192V265H100V181"/>
      <path d="M80 149H120M88 181H112" strokeWidth="4"/>
      <text x="57" y="145" fontSize="17" fill={ink} stroke="none">+</text><text x="57" y="190" fontSize="17" fill={ink} stroke="none">−</text>
      {d.switch==='none'?<path d="M235 65H325"/>:<g><circle cx="235" cy="65" r="4" fill={paper}/><circle cx="325" cy="65" r="4" fill={paper}/><path d={d.switch==='closed'?'M239 65H321':'M239 63L310 30'}/></g>}
      {d.load==='bulb'?<g><circle cx="460" cy="160" r="32" fill={d.switch==='open'?'#f1eee2':'#f9e5a2'}/><path d="M438 138L482 182M482 138L438 182"/></g>:<path d="M460 128L448 136L472 148L448 160L472 172L448 184L460 192"/>}
      <Label value={d.battery} x={165} y={160} size={18} max={16}/><Label value={d.loadLabel} x={370} y={160} size={18} max={12}/>{d.switch!=='none'&&<Label value={d.switch==='open'?'Open':'Closed'} x={280} y={92} size={15}/>}
    </g>;
  }else{
    const d=diagram,l=layout(d);width=l.width;height=l.height;const points=new Map(d.nodes.map((n,i)=>[n.id,l.positions[i]]));const vertical=d.layout==='sequence';
    content=<>
      {d.layout==='compare'&&<path d="M250 28V202" stroke="#c8cfc4" strokeDasharray="4 6"/>}
      {d.links.map((link,i)=>{
        const a=points.get(link.from),b=points.get(link.to);if(!a||!b)return null;
        let e=edgeGeometry(a,b,vertical);
        if(d.layout==='cycle'&&Math.abs(a.x-b.x)<1){
          const down=b.y>a.y,side=a.x>width/2?1:-1,outer=a.x+side*85;
          const y1=a.y+(down?32:-32),y2=b.y+(down?-32:32);
          e={path:`M${a.x+side*48} ${y1}Q${outer} ${y1} ${outer} ${(y1+y2)/2}Q${outer} ${y2} ${b.x+side*48} ${y2}`,label:{x:outer-side*9,y:(y1+y2)/2}};
        }
        return <g key={i}>
          <path d={e.path} fill="none" stroke={ink} strokeWidth="2.3" strokeLinecap="round" markerEnd={`url(#${arrow})`}/>
          <path d={e.path} fill="none" stroke={ink} strokeWidth=".65" opacity=".25" transform="translate(.8 -1.2)"/>
          {link.label&&<Label value={link.label} x={e.label.x} y={e.label.y} size={15} max={vertical?22:14} anchor={vertical?'start':'middle'} halo/>}
        </g>;
      })}
      {d.nodes.map((node,i)=>{
        const p=l.positions[i];
        return <g key={node.id}>
          <g transform={`translate(${p.x} ${p.y})`}><Glyph kind={node.kind} label={node.label}/></g>
          {vertical?<><Label value={node.label} x={180} y={p.y-8} size={21} max={21} anchor="start"/>
            {node.note&&<Label value={node.note} x={180} y={p.y+42} size={16} max={24} anchor="start" color="#647267"/>}
          </>:<><Label value={node.label} x={p.x} y={p.y+66} {...fit(node.label)}/>
            {node.note&&<Label value={node.note} x={p.x} y={p.y+108} size={15} max={23} color="#647267"/>}
          </>}
        </g>;
      })}
    </>;
  }
  return <svg className="sf-illustration"
    viewBox={`0 0 ${width} ${height}`}
    role="img"
    aria-label={diagram.layout==='plot'?`${diagram.yLabel} versus ${diagram.xLabel}`:diagram.layout==='circuit'?`${diagram.battery} series circuit with ${diagram.loadLabel}`:diagram.nodes.map(n=>n.label).join(', ')}
    xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id={arrow} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
        <path d="M1 1L7 4L1 7" stroke={ink} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      </marker>
    </defs>
    {content}
  </svg>;
}
export default FlowchartSvg;
