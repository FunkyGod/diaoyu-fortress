// Procedural original vector cells, coordinates in a 440-square artboard.
import fs from 'node:fs'
const ink='#291416', tan='#6f3523'
const g=(t,body)=>'<g transform="'+t+'">'+body+'</g>'
const p=(d,c,w=6,s=ink)=>'<path d="'+d+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'"/>'
const e=(x,y,w,h,c,l=0,s=ink)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+l+'"/>'
const n=(d,w=5,c=ink)=>p(d,'none',w,c)
const grad=(id,colors)=>'<linearGradient id="'+id+'" x1="20%" y1="0%" x2="40%" y2="100%">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="#'+c+'"/>').join('')+'</linearGradient>'
const f=x=>'url(#'+x+')'
const defs=Object.entries({face:['f4aa60','ffdfb0','ffdfba','ffa566'],hair:['684539','402421','301919'],jade:['47bfad','178c85','125051'],red:['ffb135','e56d20','b7401c'],gold:['fff897','ffc153','cd6523'],brown:['c58343','80432a','582919'],rock:['bbb5a6','948782','56525b'],iris:['291716','5c2c1f','bd6c32'],silver:['fff2d8','b6abb0','615769']}).map(([x,c])=>grad(x,c)).join('')
function eye(x,y,side,j){
 if(j===3)return n('M'+(x-17)+' '+y+'q14 -24 34 -3',9)
 return e(x,y,20,26,'#fff6e5',3)+e(x+3,y,16,24,f('iris'),3)+e(x+4,y-4,11,15,ink)+e(x-1,y-10,6,6,'white')+e(x+10,y+8,3.5,3,'#ffde71')+n('M'+(x-22)+' '+(y-9)+'q19 -33 42 -6',7)
}
function draw(stone,j){
 const hue=stone?f('red'):f('jade'),trim=stone?f('brown'):f('gold'),run=j===1,yes=j===3,side=j===2
 const boots=[-1,1].map(k=>g('translate('+(203+55*k)+' 359)rotate('+(run?-32*k:0)+')',
 p('M-28 -28H27L29 19Q55 21 50 46Q14 56 -28 48Q-32 33 -28 -28Z',f('brown'),8)+p('M-32 -4L31 -9L31 4L-31 9Z',trim,4)+n('M-21 41L36 39',5,'#bc8052'))).join('')
 const torso=p('M104 245L47 331Q93 334 124 307L92 354Q145 349 166 303L173 246Z',hue,8)+p('M126 218Q105 247 127 314L106 356Q195 401 299 361L282 307L290 234Z',hue,9)+[-2,-1,0,1,2].map(i=>g('translate('+(198+i*32)+' '+(328-i*i*2)+')rotate('+(-i*7)+')',p('M-15 0H16L20 44Q0 52 -18 44Z',trim,4)+n('M-9 12H9',3,'#ffe893'))).join('')+p('M120 301Q214 324 285 300L288 322Q216 350 119 325Z',f('brown'),6)+p('M188 312L226 312L225 340L186 339Z',f('gold'),4)
 const bangs=p('M83 176Q51 64 186 60Q311 52 324 153Q294 153 274 114Q240 140 192 138L199 113Q178 150 133 159L114 205Z',f('hair'),7)
 const face=p('M87 126Q103 40 238 66Q315 74 325 171Q349 234 266 247Q142 261 104 220Q56 216 66 181Q68 164 87 168Z',f('face'),8)+n('M80 190Q89 174 101 202',5,'#b75438')+bangs+e(159,210,24,10,'#ff9868')+e(303,203,15,9,'#ff9868')+e(155,207,5,2,'#fff2ce')+e(304,200,4,2,'#fff2ce')+eye(188,180,-1,j)+eye(281,173,1,j)+n('M160 143Q172 136 198 148M263 144Q279 129 295 136',stone?10:6)+([n('M224 210Q237 222 250 208',5),p('M217 223Q232 191 255 216L249 224Z','#a53320',4),e(238,211,8,9,ink),p('M207 201L264 199Q240 257 207 201Z','#a03227',5)+p('M222 218Q235 209 250 217Q240 233 222 218Z','#ff8b6f',0)][j])
 const hat=stone?
 (p('M98 114Q56 74 14 93L50 113L20 138Q76 144 98 114Z',hue,8)+p('M91 113Q80 37 178 45Q216 6 251 47Q309 37 321 107Q177 83 91 113Z',f('hair'),8)+p('M69 179Q38 108 107 72Q197 29 315 85L330 113Q171 81 93 169Z',hue,8)+n('M87 128Q158 52 303 92',5,'#ffe597')+e(78,126,27,23,hue,6)):
 (e(163,51,45,35,f('hair'),8)+n('M139 44Q151 25 172 31',8,'#936656')+p('M132 66L184 46L192 68L146 87Z',f('gold'),5)+p('M89 100L37 171L57 208L102 212L127 146Z',hue,8)+p('M77 141Q64 56 164 56Q291 24 327 112Q160 86 77 141Z',hue,8)+p('M70 132Q204 61 332 102L337 119Q190 94 75 151Z',trim,6)+p('M205 100L191 83L214 60L235 76L254 60L253 94L237 85Z',f('gold'),4)+e(211,78,3,4,ink)+n('M99 111Q122 78 168 75',5,'#96eee1'))
 const head=g('rotate('+[-1,6,-5,-8][j]+' 212 205)',p('M112 160Q51 167 81 220L47 213Q64 252 138 239Z',f('hair'),7)+face+hat)
 const scarf=p('M111 224Q139 263 273 242L243 279Q137 279 111 224Z',stone?f('brown'):f('gold'),6)
 const boulder=p('M230 290L247 249L302 234L346 267L339 313L285 333L244 322Z',f('rock'),8)+p('M245 265L298 240L319 252L264 269Z','#e5d9bf',0)+p('M263 272L318 258L338 274L310 308L268 303Z','#a09787',0)+n('M271 303L306 307L326 281',3,'#736761')
 const bow=p('M134 283L364 258L368 288L146 324Z',f('brown'),8)+n('M158 289L356 266',5,'#f9ac54')+p('M296 220Q375 226 381 269Q399 306 300 349L285 335Q413 265 287 232Z',f('jade'),7)+n('M297 231L206 285L295 338',4,'#4a2721')+p('M342 254L379 250L382 287L351 291Z',f('gold'),6)+p('M381 254L411 271L381 283Z',f('silver'),5)+e(363,269,6,6,'#fff4bd',2)
 const hands=p('M120 251Q83 258 97 300Q116 332 169 319L182 274Z',hue,8)+p('M122 312Q119 287 152 265L170 277L149 322Z',trim,5)+e(277,318,25,17,f('face'),6)+g('rotate('+(run?-8:yes?-12:2)+' 203 280)',stone?boulder:bow)+p('M152 317Q135 286 169 277Q199 273 201 294Q222 307 196 321Q171 334 152 317Z',f('face'),7)+n('M176 288L196 298',3,'#b8532e')
 const rockpile=stone?g('translate(10 246)',p('M38 118L69 43L99 118Z',f('gold'),6)+p('M30 129H139V104H30Z',f('brown'),6)+p('M109 98L27 25L34 15L121 88Z',f('brown'),6)+g('translate(-89 -95)scale(.49)',boulder)+p('M5 52Q45 66 74 31L65 63Q37 82 5 52Z',f('gold'),5)+e(49,128,25,25,f('brown'),6)+e(49,128,10,10,f('gold'),4)+e(126,128,25,25,f('brown'),6)+e(126,128,10,10,f('gold'),4)):''
 const body=boots+torso+head+scarf+hands+rockpile
 return g(stone?(side?'translate(-25 0)':'translate(25 0)'):'',g(side?'translate(440 0)scale(-1 1)':'translate(0 0)',body))
}
const cards=Array.from({length:8},(_,k)=>g('translate('+(k%4*440)+' '+(k>3?440:0)+')',draw(k>3,k%4))).join('')
fs.writeFileSync('art/sources/defenders.svg','<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2048" viewBox="0 0 1760 880" stroke-linejoin="round" stroke-linecap="round"><defs>'+defs+'</defs>'+cards+'</svg>')

