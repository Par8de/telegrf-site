/* Telegrf camera effects: color looks and face-tracking effects, all on this device. Nothing is uploaded.
   The camera picture is drawn through a small graphics program (color look), then face effects are drawn on top
   using Google's MediaPipe face tracker (468 points, loaded only when a face effect is first picked). The result
   is a normal video track, so calls, Showtime and the camera all send exactly what you see. */
(() => {
  'use strict';
  const MP_VER = '1.1.1';
  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + MP_VER;
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const PERSON_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const HAIR_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite';
  const BRAND = [242, 106, 28];

  // ---------- color looks ----------
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const SEPIA = [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131];
  const mixM = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
  const diag = (r, g, b) => [r, 0, 0, 0, g, 0, 0, 0, b];
  const L = (o) => Object.assign({ m: I3, o: [0, 0, 0], sat: 1, con: 1, vig: 0, grain: 0, glow: 0 }, o);
  const LOOKS = {
    none: L({}),
    warm: L({ m: diag(1.08, 1.0, 0.88), o: [0.02, 0.01, 0], sat: 1.1 }),
    cool: L({ m: diag(0.9, 1.0, 1.1), o: [0, 0.01, 0.03] }),
    vivid: L({ sat: 1.45, con: 1.12 }),
    vintage: L({ m: mixM(I3, SEPIA, 0.5), o: [0.04, 0.03, 0.02], con: 0.9, vig: 0.35, grain: 0.04 }),
    bw: L({ sat: 0, con: 1.1 }),
    noir: L({ sat: 0, con: 1.45, vig: 0.6, grain: 0.05 }),
    fade: L({ con: 0.8, o: [0.06, 0.06, 0.07], sat: 0.8 }),
    glow: L({ glow: 0.35, o: [0.02, 0.02, 0.02], sat: 1.05 }),
    sunset: L({ m: diag(1.12, 0.95, 0.9), o: [0.04, 0, 0.03], sat: 1.15, vig: 0.25 }),
    mint: L({ m: diag(0.92, 1.06, 1.0), o: [0, 0.02, 0.02] }),
    telegram: L({ m: SEPIA, o: [0.02, 0.01, -0.02], con: 0.95, vig: 0.5, grain: 0.09 })
  };
  // What the picker shows, in order. kind 'face' needs face tracking.
  const EFFECTS = [
    { id: 'none', name: 'None', kind: 'look', sw: '#888' },
    // Background: blur the room behind you, or put a picture there. Finding you in the picture happens on this device.
    { id: 'bg', name: 'Background', kind: 'bg', emoji: '🖼️', opts: ['Blur', 'More blur', 'Studio', 'Sunset', 'City night', 'Beach', 'Your photo'] },
    { id: 'dog', name: 'Dog', kind: 'face', emoji: '🐶' },
    { id: 'cat', name: 'Cat', kind: 'face', emoji: '🐱' },
    { id: 'morse', name: 'Morse sparks', kind: 'face', emoji: '✨' },
    { id: 'aura', name: 'Mood aura', kind: 'face', emoji: '🌈' },
    { id: 'deadline', name: 'Dead Line', kind: 'face', emoji: '💀' },
    { id: 'hollow', name: 'Hollow Smile', kind: 'face', emoji: '👁️' },
    { id: 'doll', name: 'Old doll', kind: 'face', emoji: '🪆' },
    // "Doctor's Office": cosmetic-surgery parodies. Tap a selected one again (or a pill under the strip) for its options.
    { id: 'lips', name: 'Lip filler', kind: 'face', emoji: '💋', opts: ['1 syringe', '2 syringes', '3 syringes deep', 'Influencer', 'Overfilled'] },
    { id: 'eyes', name: 'Eye color', kind: 'face', emoji: '👀', opts: ['Ice blue', 'Emerald', 'Hazel', 'Grey', 'Violet', 'Honey'] },
    { id: 'smile', name: 'Veneers', kind: 'face', emoji: '😁', opts: ['$0 down', 'Celebrity', 'Natural', 'Pearl', 'Bleached', 'Hollywood', 'Ivory'] },
    { id: 'grill', name: 'Grillz', kind: 'face', emoji: '💎', opts: ['Gold', 'Gold + diamonds', 'Platinum', 'Platinum + diamonds', 'Rose gold', 'Fully iced'] },
    { id: 'hair', name: 'Hair color', kind: 'hair', emoji: '💇', opts: ['Pink', 'Platinum', 'Copper', 'Blue', 'Lavender', 'Cherry', 'Silver'] },
    { id: 'ears', name: 'Big ears', kind: 'face', emoji: '👂', opts: ['Big', 'Huge'] },
    // Avatar: a cartoon you that copies your face live. Only the drawing is sent; your real face never leaves the phone.
    { id: 'avatar', name: 'Avatar', kind: 'face', emoji: '🧑‍🎤', opts: ['Curls', 'Buzz', 'Bun', 'Waves'] },
    { id: 'telegram', name: 'Telegram', kind: 'look', emoji: '📜' },
    { id: 'warm', name: 'Warm', kind: 'look', sw: '#f0a35e' },
    { id: 'cool', name: 'Cool', kind: 'look', sw: '#6fa8dc' },
    { id: 'vivid', name: 'Vivid', kind: 'look', sw: '#e0457b' },
    { id: 'vintage', name: 'Vintage', kind: 'look', sw: '#b89b72' },
    { id: 'glow', name: 'Glow', kind: 'look', sw: '#ffe9a8' },
    { id: 'sunset', name: 'Sunset', kind: 'look', sw: '#f28c6b' },
    { id: 'mint', name: 'Mint', kind: 'look', sw: '#7fd6b0' },
    { id: 'fade', name: 'Fade', kind: 'look', sw: '#a9a9b8' },
    { id: 'bw', name: 'B&W', kind: 'look', sw: '#9a9a9a' },
    { id: 'noir', name: 'Noir', kind: 'look', sw: '#333' }
  ];
  const isFace = id => (EFFECTS.find(e => e.id === id) || {}).kind === 'face';
  const isHair = id => (EFFECTS.find(e => e.id === id) || {}).kind === 'hair';
  const isBg = id => (EFFECTS.find(e => e.id === id) || {}).kind === 'bg';
  const IRIS = [[0.42, 0.66, 0.95], [0.22, 0.62, 0.36], [0.5, 0.5, 0.2], [0.6, 0.65, 0.7], [0.55, 0.38, 0.85], [0.85, 0.6, 0.22]];
  const HAIRC = [[1.0, 0.42, 0.68], [0.96, 0.92, 0.82], [0.85, 0.42, 0.18], [0.25, 0.45, 1.0], [0.72, 0.6, 0.98], [0.78, 0.08, 0.2], [0.8, 0.82, 0.86]];
  const opt = {};  // chosen option per effect

  let current = 'none';
  const listeners = new Set();
  const pipes = new Set();

  // ---------- face tracker (loaded once, on first use) ----------
  let tracker = null, trackerP = null, trackerFailed = false, visionP = null;
  function vision() {
    if (!visionP) visionP = (async () => {
      const mp = await import(/* webpackIgnore: true */ (FX.mpBase || MP_BASE) + '/vision_bundle.mjs');
      const files = await mp.FilesetResolver.forVisionTasks((FX.mpBase || MP_BASE) + '/wasm');
      return { mp, files };
    })().catch(e => { visionP = null; throw e; });
    return visionP;
  }
  let personSeg = null, personP = null, personFailed = false;
  function loadPerson() {
    if (personSeg) return Promise.resolve(personSeg);
    if (personP) return personP;
    personP = (async () => {
      const { mp, files } = await vision();
      const make = delegate => mp.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: FX.personModel || PERSON_MODEL, delegate },
        runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true
      });
      try { personSeg = await make('GPU'); } catch (_) { personSeg = await make('CPU'); }
      return personSeg;
    })().catch(e => { personFailed = true; personP = null; emit('error', e); throw e; });
    return personP;
  }
  let hairSeg = null, hairP = null, hairFailed = false;
  function loadHair() {
    if (hairSeg) return Promise.resolve(hairSeg);
    if (hairP) return hairP;
    hairP = (async () => {
      const { mp, files } = await vision();
      const make = delegate => mp.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: FX.hairModel || HAIR_MODEL, delegate },
        runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true
      });
      try { hairSeg = await make('GPU'); } catch (_) { hairSeg = await make('CPU'); }
      return hairSeg;
    })().catch(e => { hairFailed = true; hairP = null; emit('error', e); throw e; });
    return hairP;
  }
  function loadTracker() {
    if (tracker) return Promise.resolve(tracker);
    if (trackerP) return trackerP;
    trackerP = (async () => {
      const { mp, files } = await vision();
      const make = delegate => mp.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: FX.model || MODEL, delegate },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true
      });
      try { tracker = await make('GPU'); } catch (_) { tracker = await make('CPU'); }
      return tracker;
    })().catch(e => { trackerFailed = true; trackerP = null; emit('error', e); throw e; });
    return trackerP;
  }

  // ---------- WebGL color stage ----------
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2((p.x+1.)*.5,1.-(p.y+1.)*.5);gl_Position=vec4(p,0.,1.);}';
  // The first part reshapes and recolors (lips, eyes, teeth, ears, hair); then the color look is applied.
  // Masks come from the face tracker (k: red = lips, green = irises, blue = inside the mouth) and the hair finder (h).
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D t,k,h,b;uniform float bgM,bgR;varying vec2 v;uniform mat3 M;uniform vec3 O;
uniform float sat,con,vig,grain,glow,time;
uniform vec2 res;uniform vec4 bA[3];uniform vec4 bB[3];uniform float nb;
uniform float lipA,irisA,teethA,hairA,metalA;uniform vec3 irisC,hairC,metalC,metalH;uniform vec4 teethP;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec2 warp(vec2 uv){vec2 p=uv*res;for(int i=0;i<3;i++){if(float(i)>=nb)break;vec2 c=bA[i].xy;vec2 d=p-c;vec2 R=bB[i].xy;vec2 N=vec2(-R.y,R.x);
float lx=dot(d,R),ly=dot(d,N);float n=lx*lx/(bA[i].z*bA[i].z)+ly*ly/(bA[i].w*bA[i].w);
if(n<1.){float f=(1.-n)*(1.-n);lx*=1.-bB[i].z*f;ly*=1.-bB[i].w*f;p=c+lx*R+ly*N;}}return p/res;}
void main(){vec2 w=nb>0.?warp(v):v;vec3 c=texture2D(t,w).rgb;
if(bgM>0.){float pm=smoothstep(.3,.72,texture2D(h,v).r);vec3 bk;
if(bgM<1.5){vec3 s=vec3(0.);for(int i=0;i<32;i++){float a=float(i)*2.39996;float rr=sqrt((float(i)+.5)/32.);s+=texture2D(t,v+vec2(cos(a),sin(a))*rr*bgR/res).rgb;}bk=s/32.;}
else bk=texture2D(b,v).rgb;
c=mix(bk,c,pm);}
if(lipA+irisA+teethA+metalA>0.){vec2 o=2./res;
vec3 m=(texture2D(k,w).rgb*2.+texture2D(k,w+vec2(o.x,0.)).rgb+texture2D(k,w-vec2(o.x,0.)).rgb+texture2D(k,w+vec2(0.,o.y)).rgb+texture2D(k,w-vec2(0.,o.y)).rgb)/6.;
float l=lum(c);
if(lipA>0.&&m.r>0.){vec3 p=mix(vec3(l),c,1.3)*vec3(1.05,.95,1.);p+=smoothstep(.5,.85,l)*.22;c=mix(c,clamp(p,0.,1.),m.r*lipA);}
if(irisA>0.&&m.g>0.){float a=m.g*smoothstep(.03,.085,l)*(1.-smoothstep(.62,.88,l));
vec3 n=irisC*clamp(.32+1.9*(l-.08),.2,1.)+smoothstep(.45,.8,l)*.3;c=mix(c,n,a*irisA);}
if(teethA>0.&&m.b>0.){vec3 s=(texture2D(t,w+vec2(o.x,0.)).rgb+texture2D(t,w-vec2(o.x,0.)).rgb+texture2D(t,w+vec2(0.,o.y)).rgb+texture2D(t,w-vec2(0.,o.y)).rgb+c)/5.;
float a=m.b*smoothstep(.2,.4,l)*(1.-smoothstep(.07,.2,c.r-c.g));
vec3 n=vec3(clamp(lum(s)*1.05+teethP.w+(l-lum(s))*1.4,0.,.97))*teethP.rgb;c=mix(c,n,a*teethA);}
if(metalA>0.&&m.b>0.){vec3 s=(texture2D(t,w+vec2(o.x,0.)).rgb+texture2D(t,w-vec2(o.x,0.)).rgb+texture2D(t,w+vec2(0.,o.y)).rgb+texture2D(t,w-vec2(0.,o.y)).rgb+c)/5.;
vec3 s2=(texture2D(t,w+vec2(o.x*3.,0.)).rgb+texture2D(t,w-vec2(o.x*3.,0.)).rgb+texture2D(t,w+vec2(0.,o.y*3.)).rgb+texture2D(t,w-vec2(0.,o.y*3.)).rgb)/4.;
float a=m.b*smoothstep(.13,.3,l)*(1.-smoothstep(.1,.24,c.r-c.g));
float e=clamp((lum(s)-.28)/.62,0.,1.);e=e*e*(3.-2.*e);float d=(l-lum(s2))*2.4;
vec3 n=metalC*(.18+.82*e)*(.75+.5*e)+metalH*(pow(e,7.)*.55+max(d,0.)*.8)+metalC*min(d,0.)*1.2;c=mix(c,clamp(n,0.,1.),a*metalA);}}
if(hairA>0.){float a=smoothstep(.35,.8,texture2D(h,w).r);float l=lum(c);
vec3 n=hairC*(.42+1.45*l)+smoothstep(.45,.9,l)*.2;c=mix(c,clamp(n,0.,1.),a*hairA);}
c=M*c+O;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);
c=(c-.5)*con+.5;if(glow>0.){float h=smoothstep(.5,1.,l);c+=glow*h*vec3(1.,.95,.85);}
vec2 d=v-.5;c*=1.-vig*dot(d,d)*2.2;
if(grain>0.){float n=fract(sin(dot(v*vec2(12.9898,78.233)+vec2(time,time*1.7),vec2(1.,1.)))*43758.5453);c+=(n-.5)*grain;}
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
  function makeGL(canvas) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl');
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const u = n => gl.getUniformLocation(pr, n);
    const U = { M: u('M'), O: u('O'), sat: u('sat'), con: u('con'), vig: u('vig'), grain: u('grain'), glow: u('glow'), time: u('time'),
      res: u('res'), bA: u('bA'), bB: u('bB'), nb: u('nb'), lipA: u('lipA'), irisA: u('irisA'), teethA: u('teethA'), hairA: u('hairA'), irisC: u('irisC'), hairC: u('hairC'), metalA: u('metalA'), metalC: u('metalC'), metalH: u('metalH'), teethP: u('teethP'), bgM: u('bgM'), bgR: u('bgR') };
    const mkTex = unit => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return x; };
    const kTex = mkTex(1), hTex = mkTex(2), bTex = mkTex(3);
    gl.uniform1i(u('t'), 0); gl.uniform1i(u('k'), 1); gl.uniform1i(u('h'), 2); gl.uniform1i(u('b'), 3);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    const Z = { nb: 0, bA: new Float32Array(12), bB: new Float32Array(12), lipA: 0, irisA: 0, teethA: 0, hairA: 0, metalA: 0, irisC: [0, 0, 0], hairC: [0, 0, 0], metalC: [0, 0, 0], metalH: [0, 0, 0], teethP: [0.985, 0.995, 1.02, 0.12] };
    return {
      // x: reshaping and recoloring for this frame, or null
      draw(video, look, t, x) {
        x = x || Z;
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (x.mask) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, kTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.mask); }
        if (x.bgImg) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, bTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.bgImg); x.bgImg = null; }
        if (x.hair) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, x.hair.w, x.hair.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, x.hair.data); x.hair = null; }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.nb, x.nb || 0);
        if (x.nb) { gl.uniform4fv(U.bA, x.bA); gl.uniform4fv(U.bB, x.bB); }
        gl.uniform1f(U.lipA, x.lipA || 0); gl.uniform1f(U.irisA, x.irisA || 0); gl.uniform1f(U.teethA, x.teethA || 0); gl.uniform1f(U.hairA, x.hairA || 0);
        gl.uniform3fv(U.irisC, x.irisC || Z.irisC); gl.uniform3fv(U.hairC, x.hairC || Z.hairC);
        gl.uniform1f(U.bgM, x.bgM || 0); gl.uniform1f(U.bgR, x.bgR || 0); gl.uniform1f(U.metalA, x.metalA || 0); gl.uniform3fv(U.metalC, x.metalC || Z.metalC); gl.uniform3fv(U.metalH, x.metalH || Z.metalH); gl.uniform4fv(U.teethP, x.teethP || Z.teethP);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
        const m = look.m; // row-major -> column-major
        gl.uniformMatrix3fv(U.M, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
        gl.uniform3fv(U.O, look.o); gl.uniform1f(U.sat, look.sat); gl.uniform1f(U.con, look.con);
        gl.uniform1f(U.vig, look.vig); gl.uniform1f(U.grain, look.grain); gl.uniform1f(U.glow, look.glow); gl.uniform1f(U.time, (t % 1000) / 1000);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
  }

  // ---------- face geometry helpers ----------
  const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  const EYE_R = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
  const EYE_L = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];
  const LIP_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
  const LIP_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
  const IRIS_PTS = [468, 469, 470, 471, 472, 473, 474, 475, 476, 477];
  const USED = [...new Set([...OVAL, ...EYE_R, ...EYE_L, ...LIP_OUT, ...LIP_IN, ...IRIS_PTS, 1, 4, 10, 13, 14, 61, 291, 152, 234, 454, 0, 17, 127, 356])];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function faceFrame(P, W, H) {
    const p = i => P[i] ? { x: P[i].x * W, y: P[i].y * H } : null;
    const a = p(234), b = p(454), top = p(10), chin = p(152);
    const w = Math.hypot(b.x - a.x, b.y - a.y);
    const R = { x: (b.x - a.x) / w, y: (b.y - a.y) / w };
    let U = { x: top.x - chin.x, y: top.y - chin.y }; const ul = Math.hypot(U.x, U.y) || 1; U = { x: U.x / ul, y: U.y / ul };
    const C = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const at = (base, ra, ub) => ({ x: base.x + R.x * ra * w + U.x * ub * w, y: base.y + R.y * ra * w + U.y * ub * w });
    return { p, w, R, U, C, top, chin, roll: Math.atan2(R.y, R.x), h: ul, at };
  }
  const bs = (cats, name) => { const c = cats && cats.find(x => x.categoryName === name); return c ? c.score : 0; };

  // ---------- face effects ----------
  function drawDog(g, f, st, S, t) {
    const w = f.w;
    // ears: anchored either side of the top of the head, swinging with head movement
    st.dog = st.dog || { l: { a: 0, v: 0 }, r: { a: 0, v: 0 }, px: f.C.x, py: f.C.y };
    const d = st.dog, dx = f.C.x - d.px, dy = f.C.y - d.py; d.px = f.C.x; d.py = f.C.y;
    for (const [side, e] of [[-1, d.l], [1, d.r]]) {
      e.v += -0.14 * e.a - 0.16 * e.v - (dx * 0.0035 + side * dy * 0.002); e.a = clamp(e.a + e.v, -0.9, 0.9);
      const base = f.at(f.top, side * 0.44, -0.1);
      g.save(); g.translate(base.x, base.y); g.rotate(f.roll - side * 0.42 + e.a);
      const len = w * 0.72, wid = w * 0.3;
      const ear = (sc, col) => {
        g.beginPath(); g.moveTo(-wid * 0.35 * sc, 0);
        g.bezierCurveTo(-wid * 0.9 * sc, len * 0.35 * sc, -wid * 0.55 * sc, len * sc, 0, len * sc);
        g.bezierCurveTo(wid * 0.55 * sc, len * sc, wid * 0.9 * sc, len * 0.35 * sc, wid * 0.35 * sc, 0);
        g.closePath(); g.fillStyle = col; g.fill();
      };
      const grd = g.createLinearGradient(0, 0, 0, len); grd.addColorStop(0, '#7a4a22'); grd.addColorStop(1, '#4a2a12');
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = w * 0.04; ear(1, grd); g.shadowBlur = 0;
      g.translate(0, len * 0.08); ear(0.68, '#b97c4a');
      g.restore();
    }
    // tongue when the mouth opens
    const open = clamp((S.jaw - 0.22) / 0.45, 0, 1);
    if (open > 0.02) {
      const lip = f.p(14), tl = w * 0.42 * open, tw = w * 0.17;
      g.save(); g.translate(lip.x, lip.y); g.rotate(f.roll + Math.sin(t / 160) * 0.08 * open);
      g.beginPath(); g.moveTo(-tw / 2, -w * 0.02); g.lineTo(-tw / 2, tl - tw / 2); g.arc(0, tl - tw / 2, tw / 2, Math.PI, 0, true); g.lineTo(tw / 2, -w * 0.02); g.closePath();
      const tg = g.createLinearGradient(0, 0, 0, tl); tg.addColorStop(0, '#e2506f'); tg.addColorStop(1, '#ff7d98');
      g.fillStyle = tg; g.fill();
      g.strokeStyle = 'rgba(150,20,50,.6)'; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(0, w * 0.01); g.lineTo(0, tl * 0.75); g.stroke();
      g.restore();
    }
    // shiny nose
    const n = f.p(4);
    g.save(); g.translate(n.x, n.y); g.rotate(f.roll);
    const ng = g.createRadialGradient(-w * 0.03, -w * 0.03, w * 0.01, 0, 0, w * 0.12); ng.addColorStop(0, '#5a4038'); ng.addColorStop(1, '#16100d');
    g.fillStyle = ng; g.beginPath(); g.ellipse(0, -w * 0.01, w * 0.11, w * 0.075, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-w * 0.035, -w * 0.04, w * 0.03, w * 0.016, -0.3, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function drawCat(g, f, st, S, t) {
    const w = f.w;
    st.cat = st.cat || { tw: 0, next: t + 2000, side: 1 };
    const c = st.cat;
    if (t > c.next) { c.tw = 1; c.side = Math.random() < 0.5 ? -1 : 1; c.next = t + 2500 + Math.random() * 4000; }
    c.tw *= 0.9;
    for (const side of [-1, 1]) {
      const base = f.at(f.top, side * 0.3, 0.02);
      const twitch = side === c.side ? Math.sin(c.tw * 9) * 0.25 * c.tw : 0;
      g.save(); g.translate(base.x, base.y); g.rotate(f.roll + side * 0.28 + twitch);
      const hh = w * 0.42, bw = w * 0.36;
      g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = w * 0.03;
      g.fillStyle = '#3b3b44'; g.beginPath(); g.moveTo(-bw / 2, 0); g.quadraticCurveTo(-bw * 0.12, -hh * 0.7, 0, -hh); g.quadraticCurveTo(bw * 0.12, -hh * 0.7, bw / 2, 0); g.closePath(); g.fill();
      g.shadowBlur = 0; g.fillStyle = '#f4a6b8'; g.beginPath(); g.moveTo(-bw * 0.28, -hh * 0.08); g.quadraticCurveTo(0, -hh * 0.6, 0, -hh * 0.78); g.quadraticCurveTo(0, -hh * 0.6, bw * 0.28, -hh * 0.08); g.closePath(); g.fill();
      g.restore();
    }
    // whiskers
    const n = f.p(4), sway = Math.sin(t / 700) * 0.04;
    g.save(); g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = Math.max(1.5, w * 0.009); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = w * 0.01;
    for (const side of [-1, 1]) for (const k of [-1, 0, 1]) {
      const s = { x: n.x + f.R.x * side * w * 0.12 - f.U.x * w * (0.06 + k * 0.03), y: n.y + f.R.y * side * w * 0.12 - f.U.y * w * (0.06 + k * 0.03) };
      const ang = f.roll + (side > 0 ? 0 : Math.PI) + side * (k * 0.16 + sway);
      g.beginPath(); g.moveTo(s.x, s.y); g.quadraticCurveTo(s.x + Math.cos(ang) * w * 0.25, s.y + Math.sin(ang) * w * 0.25 - w * 0.02, s.x + Math.cos(ang) * w * 0.48, s.y + Math.sin(ang) * w * 0.48); g.stroke();
    }
    g.restore();
    // nose
    g.save(); g.translate(n.x, n.y); g.rotate(f.roll);
    g.fillStyle = '#ff8fab'; g.beginPath(); g.moveTo(-w * 0.055, -w * 0.035); g.lineTo(w * 0.055, -w * 0.035); g.quadraticCurveTo(w * 0.01, w * 0.04, 0, w * 0.04); g.quadraticCurveTo(-w * 0.01, w * 0.04, -w * 0.055, -w * 0.035); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-w * 0.015, -w * 0.02, w * 0.015, w * 0.008, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    // fangs when the mouth opens: big enough to read on a real mouth, with an outline so they show on teeth too
    if (S.jaw > 0.12) {
      const up = f.p(13), a = clamp((S.jaw - 0.12) / 0.25, 0, 1);
      const L = f.p(61), Rr = f.p(291), mw = L && Rr ? Math.hypot(Rr.x - L.x, Rr.y - L.y) : w * 0.4;
      g.save(); g.translate(up.x, up.y); g.rotate(f.roll);
      g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, w * 0.008); g.strokeStyle = 'rgba(70,40,40,.85)';
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = w * 0.015;
      for (const side of [-1, 1]) {
        const x = side * mw * 0.27, hw = mw * 0.09, len = mw * 0.32 * (0.45 + 0.55 * a);
        g.beginPath(); g.moveTo(x - hw, -w * 0.012); g.quadraticCurveTo(x - hw * 0.6, len * 0.55, x + side * hw * 0.15, len);
        g.quadraticCurveTo(x + hw * 0.6, len * 0.5, x + hw, -w * 0.012); g.closePath();
        g.fillStyle = '#fffdf6'; g.globalAlpha = 0.6 + 0.4 * a; g.fill(); g.shadowBlur = 0; g.stroke();
      }
      g.restore();
    }
    // eye shine
    for (const i of [468, 473]) { if (!f.p(i)) continue; const e = f.p(i); sparkle(g, e.x - w * 0.012, e.y - w * 0.012, w * 0.022, 'rgba(255,255,255,.9)'); }
  }
  function sparkle(g, x, y, r, col) {
    g.save(); g.fillStyle = col; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }

  function drawMorse(g, f, st, S, t) {
    const w = f.w;
    st.m = st.m || { closed: false, at: 0, parts: [] };
    const m = st.m, blink = (S.blinkL + S.blinkR) / 2;
    if (!m.closed && blink > 0.5) { m.closed = true; m.at = t; }
    else if (m.closed && blink < 0.3) {
      m.closed = false;
      const dash = t - m.at > 280;
      for (const i of [468, 473]) {
        const e = f.p(i) || f.p(i === 468 ? 33 : 263); if (!e) continue; const away = { x: e.x - f.C.x, y: e.y - f.C.y }; const al = Math.hypot(away.x, away.y) || 1;
        for (let k = 0; k < 6; k++) {
          const sp = w * (0.012 + Math.random() * 0.01), ang = Math.atan2(away.y, away.x) + (Math.random() - 0.5) * 1.2 - f.U.y * 0.2;
          m.parts.push({ x: e.x, y: e.y, vx: Math.cos(ang) * sp + away.x / al * 0.5, vy: Math.sin(ang) * sp - w * 0.004, life: 1, dash, rot: ang });
        }
      }
      if (m.parts.length > 120) m.parts.splice(0, m.parts.length - 120);
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const p of m.parts) {
      p.x += p.vx; p.y += p.vy; p.vy += w * 0.0003; p.life -= 0.014;
      if (p.life <= 0) continue;
      g.globalAlpha = clamp(p.life, 0, 1); g.shadowColor = 'rgb(' + BRAND + ')'; g.shadowBlur = w * 0.05; g.fillStyle = '#ffd38a';
      if (p.dash) { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); const L2 = w * 0.1, H2 = w * 0.03; roundRect(g, -L2 / 2, -H2 / 2, L2, H2, H2 / 2); g.fill(); g.restore(); }
      else { g.beginPath(); g.arc(p.x, p.y, w * 0.026, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, w * 0.011, 0, Math.PI * 2); g.fill(); }
    }
    m.parts = m.parts.filter(p => p.life > 0);
    g.restore();
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function drawAura(g, f, st, S, t) {
    const w = f.w;
    const smile = (S.smileL + S.smileR) / 2, frown = (S.frownL + S.frownR) / 2, surprise = Math.max(S.brow, (S.wideL + S.wideR) / 2, S.jaw * 0.8);
    const target = [64, 224, 208], mix = (c, k, a) => c.map((v, i) => v + (k[i] - v) * a);
    let col = target;
    col = mix(col, [255, 196, 64], clamp(smile * 1.4, 0, 1));
    col = mix(col, [90, 130, 255], clamp(frown * 2.2, 0, 1));
    col = mix(col, [255, 80, 200], clamp((surprise - 0.25) * 1.6, 0, 1));
    st.aura = st.aura ? mix(st.aura, col, 0.08) : col;
    const c = st.aura.map(Math.round).join(',');
    const oval = OVAL.map(i => f.p(i));
    const cx = oval.reduce((s, p) => s + p.x, 0) / oval.length, cy = oval.reduce((s, p) => s + p.y, 0) / oval.length;
    const pulse = 0.75 + Math.sin(t / 450) * 0.25;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    for (const [sc, a, lw] of [[1.1, 0.55, 0.05], [1.22, 0.3, 0.08], [1.36, 0.16, 0.12]]) {
      g.beginPath(); oval.forEach((p, k) => { const x = cx + (p.x - cx) * sc, y = cy + (p.y - cy) * sc; k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.strokeStyle = 'rgba(' + c + ',' + (a * pulse) + ')'; g.lineWidth = w * lw; g.shadowColor = 'rgb(' + c + ')'; g.shadowBlur = w * 0.15; g.stroke();
    }
    for (let k = 0; k < 7; k++) {
      const ph = t / 1400 + k * Math.PI * 2 / 7, rx = w * 0.85, ry = f.h * 0.85;
      const x = cx + Math.cos(ph) * rx * Math.cos(f.roll) - Math.sin(ph) * ry * Math.sin(f.roll);
      const y = cy + Math.cos(ph) * rx * Math.sin(f.roll) + Math.sin(ph) * ry * Math.cos(f.roll);
      const r = w * (0.03 + 0.015 * Math.sin(t / 300 + k));
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.5); gr.addColorStop(0, 'rgba(' + c + ',.9)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function drawTelegram(g, W, H, t) {
    const m = Math.round(Math.min(W, H) * 0.035), top = Math.round(H * 0.1), bot = Math.round(H * 0.13);
    g.save();
    g.fillStyle = '#efe3c8';
    g.fillRect(0, 0, W, m + top); g.fillRect(0, H - m - bot, W, m + bot); g.fillRect(0, 0, m, H); g.fillRect(W - m, 0, m, H);
    g.strokeStyle = '#6b5a3e'; g.lineWidth = Math.max(1, m * 0.12);
    g.strokeRect(m * 0.5, m * 0.5, W - m, H - m); g.strokeRect(m, m + top, W - 2 * m, H - 2 * m - top - bot);
    const fs = Math.round(top * 0.5);
    g.fillStyle = '#4a3b24'; g.textBaseline = 'middle';
    g.font = '700 ' + fs + 'px Georgia, "Times New Roman", serif';
    g.fillText('T E L E G R A M', m * 1.6, m + top / 2);
    g.font = '600 ' + Math.round(fs * 0.55) + 'px "Courier New", monospace'; g.textAlign = 'right';
    g.fillText('VIA TELEGRF', W - m * 1.6, m + top / 2);
    const d = new Date(), mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()];
    const who = String((FX.caption && FX.caption()) || '').trim().toUpperCase().slice(0, 24);
    const msg = (who ? 'GREETINGS FROM ' + who : 'GREETINGS') + ' STOP ' + mon + ' ' + d.getDate() + ' ' + d.getFullYear() + ' STOP';
    const shown = msg.slice(0, Math.min(msg.length, Math.floor((t % 9000) / 70)));
    let fz = Math.round(bot * 0.32); g.font = '700 ' + fz + 'px "Courier New", monospace';
    while (g.measureText(msg).width > W - m * 4 && fz > 8) { fz--; g.font = '700 ' + fz + 'px "Courier New", monospace'; }
    g.textAlign = 'left'; g.fillStyle = '#2d2416';
    g.fillText(shown + (Math.floor(t / 400) % 2 ? '_' : ''), m * 2, H - m - bot / 2);
    g.restore();
  }


  // ---------- horror: shared helpers ----------
  // A small seeded random so a mask's stains and cracks look the same every frame.
  function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
  // Local face coordinates in face widths: x to the right of the picture, y downwards, from the face centre.
  const L2 = (f, x, y) => ({ x: f.C.x + f.R.x * x * f.w - f.U.x * y * f.w, y: f.C.y + f.R.y * x * f.w - f.U.y * y * f.w });
  function pathPts(g, pts) { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); }
  function scaled(pts, s, sy) { const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length; return pts.map(p => ({ x: cx + (p.x - cx) * s, y: cy + (p.y - cy) * (sy == null ? s : sy) })); }
  function centre(pts) { return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length }; }
  let grime = null;
  function grimeTex() {
    if (grime) return grime;
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d'), r = rng(1313);
    for (let k = 0; k < 70; k++) {
      const x = r() * 256, y = r() * 320, rad = 6 + r() * 40, a = 0.05 + r() * 0.16, brown = r() < 0.7;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, brown ? 'rgba(92,64,38,' + a + ')' : 'rgba(40,40,36,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
    for (let k = 0; k < 26; k++) { // drips and streaks
      const x = r() * 256, y = r() * 200, len = 30 + r() * 110; g.strokeStyle = 'rgba(70,48,30,' + (0.06 + r() * 0.12) + ')'; g.lineWidth = 1 + r() * 4;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - 0.5) * 10, y + len * 0.4, x + (r() - 0.5) * 14, y + len * 0.7, x + (r() - 0.5) * 8, y + len); g.stroke();
    }
    for (let k = 0; k < 160; k++) { g.fillStyle = 'rgba(50,35,25,' + (0.1 + r() * 0.3) + ')'; g.beginPath(); g.arc(r() * 256, r() * 320, r() * 1.8, 0, 7); g.fill(); }
    return (grime = c);
  }
  // Morse code for the breathing holes.
  const MORSE = { R: '.-.', U: '..-', N: '-.', S: '...', O: '---', T: '-', E: '.', L: '.-..', G: '--.', F: '..-.' };
  function morseHoles(f, word, cx, cy, size, along) {
    // returns [{x,y,dash}] laid out in face coordinates, centred on (cx, cy)
    const items = []; let pos = 0;
    for (const ch of word) { for (const s of MORSE[ch] || '') { const len = s === '-' ? 2.4 : 1; items.push({ at: pos + len / 2, dash: s === '-' }); pos += len + 0.9; } pos += 1.6; }
    pos -= 2.5;
    return items.map(it => { const o = (it.at - pos / 2) * size / f.w; return along === 'v' ? { ...L2(f, cx, cy + o), dash: it.dash, v: true } : { ...L2(f, cx + o, cy), dash: it.dash, v: false }; });
  }
  function hole(g, f, h, size) {
    const w = f.w; g.save(); g.translate(h.x, h.y); g.rotate(f.roll + (h.v ? Math.PI / 2 : 0));
    if (h.dash) roundRect(g, -size * 1.2, -size * 0.45, size * 2.4, size * 0.9, size * 0.45); else { g.beginPath(); g.arc(0, 0, size * 0.48, 0, 7); }
    g.fillStyle = '#07090a'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(1, w * 0.004); g.stroke();
    g.restore();
  }
  function evilEye(g, f, eyePts, iris, S, blink, t, st) {
    const w = f.w, squint = clamp(1 - blink * 0.85, 0.12, 1);
    const holeP = scaled(eyePts, 1.55, 1.55 * (0.55 + 0.45 * squint));
    pathPts(g, holeP); g.fillStyle = '#030303'; g.fill();
    const c = iris || centre(eyePts);
    g.save(); pathPts(g, holeP); g.clip();
    const flick = 0.85 + 0.15 * Math.sin(t / 90 + (st.eyeSeed || 0));
    const r0 = w * 0.05;
    const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, r0 * 1.8);
    gr.addColorStop(0, 'rgba(255,230,180,' + flick + ')'); gr.addColorStop(0.22, 'rgba(255,60,20,' + flick + ')'); gr.addColorStop(0.6, 'rgba(160,0,0,' + (0.75 * flick) + ')'); gr.addColorStop(1, 'rgba(60,0,0,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, r0 * 1.8, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-over';
    // slit pupil
    g.translate(c.x, c.y); g.rotate(f.roll); g.fillStyle = '#000'; g.beginPath(); g.ellipse(0, 0, w * 0.007, w * 0.03 * squint + w * 0.005, 0, 0, 7); g.fill();
    g.restore();
    // glow spilling out of the hole
    g.save(); g.globalCompositeOperation = 'lighter'; g.shadowColor = 'rgba(255,40,10,.9)'; g.shadowBlur = w * 0.08 * flick; g.strokeStyle = 'rgba(255,40,10,' + (0.25 * flick) + ')'; g.lineWidth = w * 0.006; pathPts(g, holeP); g.stroke(); g.restore();
  }

  // ---------- Dead Line: a cracked, stained mask whose breathing holes spell a Morse message ----------
  function drawDeadLine(g, f, st, S, t) {
    const w = f.w;
    st.dl = st.dl || (() => { const r = rng(7777), cracks = []; for (let k = 0; k < 5; k++) { let x = (r() - 0.5) * 0.5, y = -0.35 + r() * 0.8; const pts = [{ x, y }]; const dir = r() * Math.PI * 2; for (let j = 0; j < 7; j++) { x += Math.cos(dir + (r() - 0.5) * 1.4) * 0.05; y += Math.sin(dir + (r() - 0.5) * 1.4) * 0.05; pts.push({ x, y }); } cracks.push(pts); } return { cracks, grow: 0 }; })();
    const d = st.dl; st.eyeSeed = st.eyeSeed || 1.7;
    const oval = OVAL.map(i => f.p(i)); if (oval.some(p => !p)) return;
    const mask = scaled(oval, 1.07, 1.05);
    // the mask body: bone-white with shading
    g.save(); pathPts(g, mask); g.clip();
    const mc = centre(mask);
    const body = g.createRadialGradient(mc.x - w * 0.12, mc.y - w * 0.2, w * 0.05, mc.x, mc.y, w * 0.85);
    body.addColorStop(0, '#f1ece0'); body.addColorStop(0.55, '#d9d2c2'); body.addColorStop(1, '#9e968a');
    g.fillStyle = body; g.fillRect(mc.x - w * 1.5, mc.y - w * 1.5, w * 3, w * 3);
    // centre ridge
    const top = L2(f, 0, -0.62), mid = L2(f, 0, 0.05), bot = L2(f, 0, 0.75);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = w * 0.02; g.beginPath(); g.moveTo(top.x, top.y); g.quadraticCurveTo(mid.x, mid.y, bot.x, bot.y); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = w * 0.012; g.beginPath(); g.moveTo(top.x + f.R.x * w * 0.02, top.y + f.R.y * w * 0.02); g.quadraticCurveTo(mid.x + f.R.x * w * 0.02, mid.y + f.R.y * w * 0.02, bot.x + f.R.x * w * 0.02, bot.y + f.R.y * w * 0.02); g.stroke();
    // grime, rotated with the head
    g.translate(mc.x, mc.y); g.rotate(f.roll); g.globalAlpha = 0.95; g.drawImage(grimeTex(), -w * 0.62, -w * 0.78, w * 1.24, w * 1.55); g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // cracks: they spread when the mouth opens
    d.grow += ((S.jaw > 0.3 ? 1 : 0.35) - d.grow) * 0.06;
    g.strokeStyle = 'rgba(25,18,12,.85)'; g.lineWidth = Math.max(1, w * 0.006); g.lineJoin = 'round';
    for (const cr of d.cracks) { const n = Math.max(2, Math.round(cr.length * d.grow)); g.beginPath(); cr.slice(0, n).forEach((p, k) => { const q = L2(f, p.x, p.y); k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }); g.stroke(); }
    // static crackle when the mouth is open
    if (S.jaw > 0.25) { const r = rng(Math.floor(t / 50)), a = clamp((S.jaw - 0.25) * 1.6, 0, 0.7); for (let k = 0; k < 140; k++) { const q = L2(f, (r() - 0.5) * 1.1, (r() - 0.5) * 1.4); g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + a + ')'; g.fillRect(q.x, q.y, w * 0.02 * r() + 1, Math.max(1, w * 0.004)); } }
    g.restore();
    // edge shadow so the mask sits on the face
    g.save(); pathPts(g, mask); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = w * 0.02; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = w * 0.05; g.stroke(); g.restore();
    // straps
    g.save(); g.strokeStyle = 'rgba(20,20,20,.85)'; g.lineWidth = w * 0.035;
    for (const side of [-1, 1]) { const a = L2(f, side * 0.5, -0.12), b = L2(f, side * 0.68, -0.18); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    g.restore();
    // breathing holes: "RUN" across the forehead, "SOS" down each cheek, "TELEGRF" along the jaw
    const hs = w * 0.034;
    for (const h of morseHoles(f, 'RUN', 0, -0.38, hs * 0.85, 'h')) hole(g, f, h, hs);
    for (const side of [-1, 1]) for (const h of morseHoles(f, 'SOS', side * 0.33, 0.18, hs * 0.55, 'v')) hole(g, f, h, hs * 0.75);
    for (const h of morseHoles(f, 'TELEGRF', 0, 0.5, hs * 0.3, 'h')) hole(g, f, h, hs * 0.45);
    // mouth slot that opens with the jaw
    const mo = L2(f, 0, 0.33 + S.jaw * 0.05);
    g.save(); g.translate(mo.x, mo.y); g.rotate(f.roll); g.fillStyle = '#060606'; roundRect(g, -w * 0.09, -w * 0.012, w * 0.18, w * 0.024 + w * 0.07 * S.jaw, w * 0.012); g.fill(); g.restore();
    // the evil eyes
    evilEye(g, f, EYE_R.map(i => f.p(i)), f.p(468), S, S.blinkR, t, st);
    evilEye(g, f, EYE_L.map(i => f.p(i)), f.p(473), S, S.blinkL, t, st);
  }

  // ---------- Hollow Smile: waxy grey skin, unblinking pinprick eyes, a smile that stretches too far ----------

  // ---------- Old doll: an antique porcelain face over yours, with painted features and cracks that spread when you smile ----------
  function drawDoll(g, f, P, W, H, st, S, t) {
    const pt = i => ({ x: P[i].x * W, y: P[i].y * H }), w = f.w;
    if (!st.dl || st.dl.c.width !== W || st.dl.c.height !== H) { const c = document.createElement('canvas'); c.width = W; c.height = H; st.dl = { c, x: c.getContext('2d'), crack: 0.35 }; }
    const d = st.dl, x = d.x;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    const poly = (ids, sc, cx, cy) => { x.beginPath(); ids.forEach((i, k) => { const q = pt(i), px = cx + (q.x - cx) * sc, py = cy + (q.y - cy) * sc; k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); };
    const ctr = ids => { let a = 0, b = 0; for (const i of ids) { const q = pt(i); a += q.x; b += q.y; } return { x: a / ids.length, y: b / ids.length }; };
    const smile = S ? clamp((S.smileL + S.smileR) / 2, 0, 1) : 0, jaw = S ? clamp(S.jaw * 1.3, 0, 1) : 0;
    // the porcelain: slightly bigger than the face, off-white with grey shading at the edges
    const fc = f.C;
    poly(OVAL, 1.04, fc.x, fc.y);
    const pg = x.createRadialGradient(fc.x - f.R.x * w * 0.12, fc.y - w * 0.15, w * 0.1, fc.x, fc.y, w * 0.85);
    pg.addColorStop(0, '#fbf6ee'); pg.addColorStop(0.55, '#ece3d6'); pg.addColorStop(0.85, '#cfc4b4'); pg.addColorStop(1, '#a89c8a');
    x.fillStyle = pg; x.fill();
    // age: tiny speckles and stains, fixed to the face
    x.save(); x.clip();
    if (!st.dlSp) { const r = rng(17); st.dlSp = Array.from({ length: 90 }, () => [r() * 2 - 1, r() * 2.2 - 1.1, r(), r()]); }
    for (const [a, b, s2, k] of st.dlSp) { const p = f.at(fc, a * 0.5, -b * 0.6); x.fillStyle = k < 0.15 ? 'rgba(140,110,80,.12)' : 'rgba(90,80,70,.2)'; x.beginPath(); x.arc(p.x, p.y, (k < 0.15 ? 3 : 1.1) * (0.5 + s2) * w / 300, 0, 7); x.fill(); }
    // a shine on the forehead and cheek, like glazed china
    x.globalCompositeOperation = 'lighter';
    const hp = f.at(f.top, -0.12, -0.18), sh = x.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, w * 0.22); sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
    // cracks: grow slowly over time and faster when you smile
    d.crack = Math.min(1, d.crack + 0.0025 + smile * 0.02);
    if (!st.dlCr) { const r = rng(5); st.dlCr = [[-0.2, 0.5], [0.28, 0.22], [-0.36, -0.1], [0.1, 0.42], [0.34, -0.18], [-0.05, -0.38]].map(([a, b]) => { const br = []; let px = a, py = b, ang = r() * 6.28; for (let i = 0; i < 10; i++) { ang += (r() - 0.5) * 1.1; const nx = px + Math.cos(ang) * 0.05, ny = py + Math.sin(ang) * 0.05; br.push([px, py, nx, ny, i, r() < 0.35 ? ang + (r() < 0.5 ? 1 : -1) * 0.9 : null]); px = nx; py = ny; } return br; }); }
    x.lineCap = 'round';
    for (const br of st.dlCr) for (const [a, b, c2, e, i, side] of br) {
      const vis = clamp(d.crack * 10 - i, 0, 1); if (vis <= 0) continue;
      const p1 = f.at(fc, a, b), p2 = f.at(fc, a + (c2 - a) * vis, b + (e - b) * vis);
      x.strokeStyle = 'rgba(55,40,32,.85)'; x.lineWidth = Math.max(1.4, w * 0.009); x.beginPath(); x.moveTo(p1.x, p1.y); x.lineTo(p2.x, p2.y); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = Math.max(0.6, w * 0.003); x.beginPath(); x.moveTo(p1.x + 1, p1.y + 1); x.lineTo(p2.x + 1, p2.y + 1); x.stroke();
      if (side != null && vis >= 1) { const q = f.at(fc, c2 + Math.cos(side) * 0.04, e + Math.sin(side) * 0.04); x.strokeStyle = 'rgba(60,45,35,.6)'; x.lineWidth = Math.max(0.8, w * 0.004); x.beginPath(); x.moveTo(p2.x, p2.y); x.lineTo(q.x, q.y); x.stroke(); }
    }
    x.restore();
    // painted cheeks
    for (const s2 of [-1, 1]) { const c = f.at(fc, s2 * 0.24, -0.08 + smile * 0.03), rg = x.createRadialGradient(c.x, c.y, 0, c.x, c.y, w * 0.11); rg.addColorStop(0, 'rgba(225,90,110,.55)'); rg.addColorStop(0.6, 'rgba(225,100,120,.3)'); rg.addColorStop(1, 'rgba(225,100,120,0)'); x.fillStyle = rg; x.beginPath(); x.arc(c.x, c.y, w * 0.11, 0, 7); x.fill(); }
    // eyes: dark sunken sockets, then holes so your own eyes show through, with painted lashes
    for (const [ids, s2] of [[EYE_R, -1], [EYE_L, 1]]) {
      const c = ctr(ids);
      poly(ids, 1.75, c.x, c.y); const sg = x.createRadialGradient(c.x, c.y, w * 0.03, c.x, c.y, w * 0.13); sg.addColorStop(0, 'rgba(40,25,30,.85)'); sg.addColorStop(0.6, 'rgba(70,45,50,.45)'); sg.addColorStop(1, 'rgba(90,60,60,0)'); x.fillStyle = sg; x.fill();
      x.save(); x.globalCompositeOperation = 'destination-out'; poly(ids, 1.08, c.x, c.y); x.fill(); x.restore();
      x.strokeStyle = '#1e1214'; x.lineWidth = Math.max(1.5, w * 0.01); x.lineCap = 'round';
      const top = ids.slice(0, 9);
      top.forEach((i, k) => { if (k % 2) return; const q = pt(i), dx = q.x - c.x, dy = q.y - c.y, l = Math.hypot(dx, dy) || 1, len = w * (0.055 + Math.sin(k / 8 * Math.PI) * 0.035); x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(q.x + dx / l * len - f.U.x * len * 0.6, q.y + dy / l * len - f.U.y * len * 0.6); x.stroke(); });
      // thin painted brow, high and arched
      const b0 = f.at(c, -s2 * 0.1, 0.13), b1 = f.at(c, s2 * 0.0, 0.19), b2 = f.at(c, s2 * 0.12, 0.12);
      x.lineWidth = Math.max(1, w * 0.008); x.strokeStyle = 'rgba(60,35,30,.85)'; x.beginPath(); x.moveTo(b0.x, b0.y); x.quadraticCurveTo(b1.x, b1.y, b2.x, b2.y); x.stroke();
    }
    // a small painted rosebud mouth; when you open your mouth, your real mouth shows through the middle
    const lc = ctr(LIP_OUT);
    poly(LIP_OUT, 0.72, lc.x, lc.y); const lg = x.createLinearGradient(0, lc.y - w * 0.05, 0, lc.y + w * 0.05); lg.addColorStop(0, '#b3203a'); lg.addColorStop(1, '#7d1226'); x.fillStyle = lg; x.fill();
    x.fillStyle = 'rgba(255,255,255,.35)'; const lh = f.at(lc, -0.03, 0.02); x.beginPath(); x.ellipse(lh.x, lh.y, w * 0.025, w * 0.008, f.roll, 0, 7); x.fill();
    if (jaw > 0.12) { x.save(); x.globalCompositeOperation = 'destination-out'; const ic = ctr(LIP_IN); poly(LIP_IN, 0.9, ic.x, ic.y); x.fill(); x.restore(); }
    // a dark outline where the mask meets the skin, so it reads as a mask
    poly(OVAL, 1.04, fc.x, fc.y); x.strokeStyle = 'rgba(70,60,50,.45)'; x.lineWidth = Math.max(1.5, w * 0.012); x.stroke();
    g.drawImage(d.c, 0, 0);
  }

  function drawHollow(g, f, st, S, t) {
    const w = f.w, W = g.canvas.width, H = g.canvas.height;
    const oval = OVAL.map(i => f.p(i)); if (oval.some(p => !p)) return;
    const face = scaled(oval, 1.02);
    g.save(); pathPts(g, face); g.clip();
    g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.85)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(176,184,172,.9)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(70,76,72,.35)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    // sunken shadows round the eyes and under the cheekbones
    for (const eye of [EYE_R, EYE_L]) { const c = centre(eye.map(i => f.p(i))); const gr = g.createRadialGradient(c.x, c.y, w * 0.02, c.x, c.y, w * 0.2); gr.addColorStop(0, 'rgba(20,18,22,.75)'); gr.addColorStop(0.55, 'rgba(30,26,32,.45)'); gr.addColorStop(1, 'rgba(30,26,32,0)'); g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, w * 0.2, 0, 7); g.fill(); }
    for (const side of [-1, 1]) { const c = L2(f, side * 0.3, 0.2); const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, w * 0.16); gr.addColorStop(0, 'rgba(25,25,30,.35)'); gr.addColorStop(1, 'rgba(25,25,30,0)'); g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, w * 0.16, 0, 7); g.fill(); }
    g.restore();
    // eyes that never blink: drawn open over the real eyes, pale with tiny pupils
    for (const [eye, iris] of [[EYE_R, 468], [EYE_L, 473]]) {
      const pts = eye.map(i => f.p(i)), c = centre(pts), corner1 = pts[0], corner2 = pts[8];
      const ew = Math.hypot(corner2.x - corner1.x, corner2.y - corner1.y) * 0.62, eh = ew * 0.62;
      g.save(); g.translate(c.x, c.y); g.rotate(f.roll);
      g.fillStyle = '#e9e6dc'; g.beginPath(); g.ellipse(0, 0, ew, eh, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(160,40,40,.35)'; g.lineWidth = Math.max(1, w * 0.003);
      const r = rng(iris); for (let k = 0; k < 5; k++) { const a = r() * 7; g.beginPath(); g.moveTo(Math.cos(a) * ew, Math.sin(a) * eh); g.lineTo(Math.cos(a) * ew * 0.4, Math.sin(a) * eh * 0.4); g.stroke(); }
      g.strokeStyle = 'rgba(10,10,10,.8)'; g.lineWidth = Math.max(1, w * 0.006); g.beginPath(); g.ellipse(0, 0, ew, eh, 0, 0, 7); g.stroke();
      const ip = f.p(iris); let px = 0, py = 0; if (ip) { const dx = ip.x - c.x, dy = ip.y - c.y; px = clamp((dx * Math.cos(-f.roll) - dy * Math.sin(-f.roll)) * 1.4, -ew * 0.5, ew * 0.5); py = clamp((dx * Math.sin(-f.roll) + dy * Math.cos(-f.roll)) * 1.4, -eh * 0.4, eh * 0.4); }
      g.fillStyle = '#000'; g.beginPath(); g.arc(px, py, w * 0.011, 0, 7); g.fill();
      g.restore();
    }
    // the smile: stretches past the mouth, further the more you smile
    const smile = clamp((S.smileL + S.smileR) / 2, 0, 1), a = 0.25 + smile * 0.75;
    const m1 = f.p(61), m2 = f.p(291), mid = f.p(14) || centre([m1, m2]);
    if (m1 && m2) {
      const out = side => { const c = side < 0 ? m1 : m2; return { x: c.x + f.R.x * side * w * 0.2 * a + f.U.x * w * 0.12 * a, y: c.y + f.R.y * side * w * 0.2 * a + f.U.y * w * 0.12 * a }; };
      const e1 = out(-1), e2 = out(1), low = { x: mid.x - f.U.x * w * 0.05 * a, y: mid.y - f.U.y * w * 0.05 * a };
      g.save(); g.lineCap = 'round';
      g.fillStyle = 'rgba(8,4,6,.92)'; g.beginPath(); g.moveTo(e1.x, e1.y); g.quadraticCurveTo(low.x - f.R.x * w * 0.1, low.y - f.R.y * w * 0.1, low.x, low.y + (0)); g.quadraticCurveTo(low.x + f.R.x * w * 0.1, low.y + f.R.y * w * 0.1, e2.x, e2.y);
      const lip = { x: mid.x + f.U.x * w * 0.01, y: mid.y + f.U.y * w * 0.01 };
      g.quadraticCurveTo(lip.x + f.R.x * w * 0.12, lip.y + f.R.y * w * 0.12, lip.x, lip.y); g.quadraticCurveTo(lip.x - f.R.x * w * 0.12, lip.y - f.R.y * w * 0.12, e1.x, e1.y); g.fill();
      g.strokeStyle = 'rgba(120,30,40,.8)'; g.lineWidth = Math.max(1.5, w * 0.01); g.stroke();
      g.restore();
    }
    // VHS glitch every few seconds: slices of the picture jump sideways
    st.hz = st.hz || { next: t + 2500, until: 0 };
    if (t > st.hz.next) { st.hz.until = t + 260; st.hz.next = t + 2500 + Math.random() * 3000; }
    if (t < st.hz.until) {
      const r = rng(Math.floor(t / 40));
      for (let k = 0; k < 6; k++) { const y = Math.floor(r() * H), hh = Math.floor(H * (0.02 + r() * 0.07)), dx = Math.round((r() - 0.5) * W * 0.08); try { g.drawImage(g.canvas, 0, y, W, hh, dx, y, W, hh); } catch (_) {} }
      g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    }
  }

  // ---------- one camera pipeline ----------
  let hiddenTicker = null;
  function ticker() {
    if (hiddenTicker) return hiddenTicker;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }));
      hiddenTicker = new Worker(url);
    } catch (_) { hiddenTicker = null; }
    return hiddenTicker;
  }
  function wrap(track) {
    if (!track || track.kind !== 'video' || !FX.ok) return track;
    try {
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.autoplay = true;
      video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
      document.body.appendChild(video);
      video.srcObject = new MediaStream([track]);
      video.play().catch(() => {});
      const glc = document.createElement('canvas'), out = document.createElement('canvas');
      const set = track.getSettings ? track.getSettings() : {};
      const fit = (w, h) => { const k = Math.min(1, 1280 / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
      [out.width, out.height] = fit(set.width || 640, set.height || 480); glc.width = out.width; glc.height = out.height;
      const gl = makeGL(glc); if (!gl) { video.remove(); return track; }
      const g = out.getContext('2d');
      const stream = out.captureStream ? out.captureStream(30) : null;
      const res = stream && stream.getVideoTracks()[0];
      if (!res) { video.remove(); return track; }
      const pipe = { video, out, g, gl, glc, track, res, st: {}, smooth: null, lastTs: -1, slow: 0, frames: 0, dead: false };
      pipes.add(pipe);
      const stopAll = () => {
        if (pipe.dead) return; pipe.dead = true; pipes.delete(pipe);
        try { track.stop(); } catch (_) {}
        video.srcObject = null; video.remove();
        if (pipe.tick) pipe.tick.removeEventListener('message', pipe.onTick);
      };
      const origStop = res.stop.bind(res);
      res.stop = () => { origStop(); stopAll(); };
      track.addEventListener('ended', () => { stopAll(); try { origStop(); } catch (_) {} });
      res._fxPipe = pipe;
      const loop = () => {
        if (pipe.dead) return;
        if (!document.hidden) {
          if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
        }
        frame(pipe);
      };
      pipe.onTick = () => { if (document.hidden && !pipe.dead) frame(pipe); };
      const tk = ticker(); if (tk) { pipe.tick = tk; tk.addEventListener('message', pipe.onTick); }
      document.addEventListener('visibilitychange', () => { if (!document.hidden && !pipe.dead) loop(); });
      loop();
      return res;
    } catch (e) { return track; }
  }

  // ---------- reshaping and recoloring (done inside the graphics program, so it looks like real skin and hair) ----------
  const RESHAPE = new Set(['lips', 'eyes', 'smile', 'ears', 'grill']);
  function bulge(x, i, c, R, rx, ry, kx, ky) {
    x.bA.set([c.x, c.y, Math.max(1, rx), Math.max(1, ry)], i * 4); x.bB.set([R.x, R.y, kx, ky], i * 4); x.nb = i + 1;
  }
  function maskCtx(pipe, W, H) {
    const mw = Math.max(2, Math.round(W / 2)), mh = Math.max(2, Math.round(H / 2));
    if (!pipe.mk) { pipe.mk = document.createElement('canvas'); pipe.mkg = pipe.mk.getContext('2d'); }
    if (pipe.mk.width !== mw || pipe.mk.height !== mh) { pipe.mk.width = mw; pipe.mk.height = mh; }
    const m = pipe.mkg; m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; m.fillRect(0, 0, mw, mh);
    m.setTransform(mw / W, 0, 0, mh / H, 0, 0); m.globalCompositeOperation = 'lighter';
    return m;
  }
  function reshape(pipe, eff, P, W, H) {
    const f = faceFrame(P, W, H); if (!(f.w > 4)) return null;
    const pt = i => ({ x: P[i].x * W, y: P[i].y * H }), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const poly = (m, ids) => { m.beginPath(); ids.forEach((i, k) => { const q = pt(i); k ? m.lineTo(q.x, q.y) : m.moveTo(q.x, q.y); }); m.closePath(); };
    const x = { nb: 0, bA: new Float32Array(12), bB: new Float32Array(12) };
    const o = opt[eff] || 0;
    if (eff === 'lips') {
      const level = [0.34, 0.47, 0.6, 0.68, 0.75][o] || 0.47, grow = [1, 1, 1, 1.18, 1.38][o] || 1;
      const c = mid(pt(13), pt(14)), wd = dist(pt(61), pt(291)), th = dist(pt(0), pt(17));
      bulge(x, 0, c, f.R, wd * (0.62 + (grow - 1) * 0.25), Math.max(th * 0.95, wd * 0.32) * grow, level * (o > 2 ? 0.24 : 0.16), level);
      const m = maskCtx(pipe, W, H); m.fillStyle = '#f00';
      m.beginPath(); LIP_OUT.forEach((i, k) => { const q = pt(i); k ? m.lineTo(q.x, q.y) : m.moveTo(q.x, q.y); }); m.closePath();
      LIP_IN.forEach((i, k) => { const q = pt(i); k ? m.lineTo(q.x, q.y) : m.moveTo(q.x, q.y); }); m.closePath(); m.fill('evenodd');
      x.mask = pipe.mk; x.lipA = 0.4 + level * 0.6;
    } else if (eff === 'eyes') {
      const m = maskCtx(pipe, W, H); m.fillStyle = '#0f0';
      for (const [ctr, ring, lid] of [[468, [469, 470, 471, 472], EYE_R], [473, [474, 475, 476, 477], EYE_L]]) {
        if (!P[ctr]) continue;
        const c = pt(ctr), r = ring.reduce((a, i) => a + dist(c, pt(i)), 0) / ring.length;
        // a ring: the pupil in the middle stays black, and the edge fades like a real iris
        const gr = m.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 1.08);
        gr.addColorStop(0, 'rgba(0,255,0,0)'); gr.addColorStop(0.3, 'rgba(0,255,0,0)'); gr.addColorStop(0.46, 'rgba(0,255,0,1)');
        gr.addColorStop(0.84, 'rgba(0,255,0,1)'); gr.addColorStop(1, 'rgba(0,255,0,0.45)');
        m.save(); poly(m, lid); m.clip(); m.fillStyle = gr; m.beginPath(); m.arc(c.x, c.y, r * 1.08, 0, Math.PI * 2); m.fill(); m.restore();
      }
      x.mask = pipe.mk; x.irisA = 0.8; x.irisC = IRIS[o] || IRIS[0];
    } else if (eff === 'smile') {
      const m = maskCtx(pipe, W, H); m.fillStyle = '#00f'; poly(m, LIP_IN); m.fill();
      // [strength, tint r, g, b, brightness lift]
      const V = [[0.7, 0.985, 0.995, 1.02, 0.12], [1, 0.985, 0.995, 1.02, 0.12], [0.7, 1.0, 0.975, 0.93, 0.1], [0.9, 0.995, 0.99, 1.03, 0.15],
        [1, 0.96, 0.99, 1.07, 0.2], [1, 0.99, 1.0, 1.02, 0.27], [0.85, 1.03, 0.95, 0.8, 0.12]][o] || [0.7, 0.985, 0.995, 1.02, 0.12];
      x.mask = pipe.mk; x.teethA = V[0]; x.teethP = V.slice(1);
    } else if (eff === 'grill') {
      const m = maskCtx(pipe, W, H); m.fillStyle = '#00f'; poly(m, LIP_IN); m.fill();
      // [base color, highlight color] for gold, platinum and rose gold
      const GOLD = [[0.86, 0.6, 0.14], [1.0, 0.9, 0.55]], PLAT = [[0.6, 0.62, 0.67], [0.95, 0.97, 1.0]], ROSE = [[0.84, 0.5, 0.4], [1.0, 0.82, 0.74]];
      const mt = [GOLD, GOLD, PLAT, PLAT, ROSE, PLAT][o] || GOLD;
      x.mask = pipe.mk; x.metalA = 0.92; x.metalC = mt[0]; x.metalH = mt[1];
      x.ice = [0, 0.6, 0, 0.6, 0, 1][o] || 0;   // how many diamonds: none, a row on top, or every tooth
    } else if (eff === 'ears') {
      const k = o === 1 ? 0.68 : 0.5, U = f.U;
      const a = pt(234), b = pt(454);
      // centered just outside the face edge, where the ears are, so the cheeks stay as they are
      bulge(x, 0, { x: a.x - f.R.x * f.w * 0.13 - U.x * f.w * 0.05, y: a.y - f.R.y * f.w * 0.13 - U.y * f.w * 0.05 }, f.R, f.w * 0.17, f.w * 0.3, k, k);
      bulge(x, 1, { x: b.x + f.R.x * f.w * 0.13 - U.x * f.w * 0.05, y: b.y + f.R.y * f.w * 0.13 - U.y * f.w * 0.05 }, f.R, f.w * 0.17, f.w * 0.3, k, k);
    }
    return x;
  }
  function hairStep(pipe, video, t0) {
    if (!hairSeg) { if (!hairFailed) loadHair().catch(() => {}); return null; }
    const x = { hairA: 0.82, hairC: HAIRC[opt.hair || 0] || HAIRC[0] };
    pipe.hairN = (pipe.hairN || 0) + 1;
    if (!pipe.hairBuf || pipe.hairN % 2 === 0) {
      let r = null;
      try { const ts = Math.max((pipe.hairTs || 0) + 1, Math.round(t0)); pipe.hairTs = ts; r = hairSeg.segmentForVideo(video, ts); } catch (_) {}
      const ms = r && r.confidenceMasks;
      if (ms && ms.length) {
        const mk = ms[ms.length - 1], fa = mk.getAsFloat32Array(), n = mk.width * mk.height;
        let buf = pipe.hairBuf;
        if (!buf || buf.w !== mk.width || buf.h !== mk.height) buf = pipe.hairBuf = { w: mk.width, h: mk.height, data: new Uint8Array(n), fresh: true };
        const d = buf.data, first = buf.fresh; buf.fresh = false;
        for (let i = 0; i < n; i++) { const v = fa[i] * 255; d[i] = first ? v : d[i] * 0.35 + v * 0.65; }
        x.hair = buf;
      }
      try { if (r && r.close) r.close(); else if (ms) ms.forEach(m => m.close && m.close()); } catch (_) {}
    }
    return x;
  }

  // ---------- background pictures, drawn here (no downloads), and your own photo ----------
  let bgPhoto = null;
  function bgPicture(i, W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), m = Math.min(W, H);
    const lin = (stops, x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr; };
    if (i === 2) {   // studio: soft grey-blue backdrop with a pool of light
      g.fillStyle = lin([[0, '#3d4a5c'], [1, '#1c222c']], 0, 0, 0, H); g.fillRect(0, 0, W, H);
      const sp = g.createRadialGradient(W / 2, H * 0.4, m * 0.05, W / 2, H * 0.45, Math.max(W, H) * 0.6); sp.addColorStop(0, 'rgba(210,225,245,.55)'); sp.addColorStop(1, 'rgba(210,225,245,0)'); g.fillStyle = sp; g.fillRect(0, 0, W, H);
    } else if (i === 3) {   // sunset over hills
      g.fillStyle = lin([[0, '#2b1a5a'], [0.45, '#e2557a'], [0.75, '#ffb35c'], [1, '#ffd9a0']], 0, 0, 0, H); g.fillRect(0, 0, W, H);
      const sun = g.createRadialGradient(W * 0.62, H * 0.62, 0, W * 0.62, H * 0.62, m * 0.35); sun.addColorStop(0, 'rgba(255,240,200,1)'); sun.addColorStop(0.3, 'rgba(255,210,140,.9)'); sun.addColorStop(1, 'rgba(255,180,120,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H);
      const hill = (y, amp, col, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin(x / W * 5 + ph) * amp + Math.sin(x / W * 13 + ph * 2) * amp * 0.3); g.lineTo(W, H); g.fill(); };
      hill(H * 0.72, H * 0.05, '#7a3058', 1); hill(H * 0.8, H * 0.04, '#4b1f45', 3); hill(H * 0.9, H * 0.03, '#2a1230', 5);
    } else if (i === 4) {   // city at night, out of focus
      g.fillStyle = lin([[0, '#070b1e'], [1, '#1b1440']], 0, 0, 0, H); g.fillRect(0, 0, W, H);
      const r = (n => () => { n = (n * 16807) % 2147483647; return n / 2147483647; })(7);
      for (let k = 0; k < 18; k++) { const bw = W * (0.04 + r() * 0.07), bh = H * (0.25 + r() * 0.5), bx = r() * W; g.fillStyle = 'rgba(15,20,45,.9)'; g.fillRect(bx, H - bh, bw, bh); }
      for (let k = 0; k < 70; k++) { const x = r() * W, y = H * (0.3 + r() * 0.7), rad = m * (0.01 + r() * 0.04), col = ['255,200,120', '255,120,160', '120,180,255', '255,240,200'][Math.floor(r() * 4)];
        const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${col},.75)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); }
    } else if (i === 5) {   // beach
      g.fillStyle = lin([[0, '#58b8f0'], [0.55, '#bfe7ff']], 0, 0, 0, H * 0.55); g.fillRect(0, 0, W, H * 0.56);
      g.fillStyle = lin([[0, '#1f8fbf'], [1, '#45c3d8']], 0, H * 0.55, 0, H * 0.72); g.fillRect(0, H * 0.55, W, H * 0.18);
      g.fillStyle = 'rgba(255,255,255,.7)'; for (let k = 0; k < 4; k++) { g.fillRect(0, H * (0.6 + k * 0.03), W, 2); }
      g.fillStyle = lin([[0, '#f3dcae'], [1, '#e2c088']], 0, H * 0.72, 0, H); g.fillRect(0, H * 0.72, W, H * 0.28);
      for (const [x, y, s] of [[0.2, 0.18, 1], [0.75, 0.12, 0.8]]) { g.fillStyle = 'rgba(255,255,255,.9)'; for (const [dx, dy, rr] of [[0, 0, 0.05], [0.05, 0.01, 0.04], [-0.05, 0.015, 0.035]]) { g.beginPath(); g.arc(W * (x + dx * s), H * (y + dy), m * rr * s, 0, 7); g.fill(); } }
    } else if (i === 6 && bgPhoto) {   // your own photo, filling the frame
      const sc = Math.max(W / bgPhoto.width, H / bgPhoto.height), w = bgPhoto.width * sc, h = bgPhoto.height * sc;
      g.drawImage(bgPhoto, (W - w) / 2, (H - h) / 2, w, h);
    } else { g.fillStyle = '#20242c'; g.fillRect(0, 0, W, H); }
    return c;
  }
  function bgStep(pipe, video, t0, W, H) {
    if (!personSeg) { if (!personFailed) loadPerson().catch(() => {}); return null; }
    const o = opt.bg || 0, x = { bgM: o < 2 ? 1 : 2, bgR: (o === 1 ? 0.05 : 0.025) * Math.max(W, H) };
    if (o >= 2) { const key = o + 'x' + W + 'x' + H + (o === 6 ? ':' + (bgPhoto ? bgPhoto.width + '/' + bgPhoto.height : 0) : ''); if (pipe.bgKey !== key) { pipe.bgKey = key; x.bgImg = bgPicture(o, W, H); } }
    else pipe.bgKey = '';
    pipe.hairN = (pipe.hairN || 0) + 1;
    if (!pipe.hairBuf || pipe.hairN % 2 === 0) {
      let r = null;
      try { const ts = Math.max((pipe.hairTs || 0) + 1, Math.round(t0)); pipe.hairTs = ts; r = personSeg.segmentForVideo(video, ts); } catch (_) {}
      const ms = r && r.confidenceMasks;
      if (ms && ms.length) {
        const mk = ms[ms.length - 1], fa = mk.getAsFloat32Array(), n = mk.width * mk.height;
        let buf = pipe.hairBuf;
        if (!buf || buf.w !== mk.width || buf.h !== mk.height) buf = pipe.hairBuf = { w: mk.width, h: mk.height, data: new Uint8Array(n), fresh: true };
        const d = buf.data, first = buf.fresh; buf.fresh = false;
        // Some versions of the model mark the background instead of the person: check once, using the middle vs the edges.
        if (pipe.bgInv == null) { const w = mk.width, h = mk.height; let c = 0, e = 0, cn = 0, en = 0;
          for (let y = 0; y < h; y += 4) for (let xx = 0; xx < w; xx += 4) { const v = fa[y * w + xx], mid = Math.abs(xx / w - 0.5) < 0.18 && y / h > 0.3; if (mid) { c += v; cn++; } else if (xx < w * 0.08 || xx > w * 0.92) { e += v; en++; } }
          pipe.bgInv = cn && en ? c / cn < e / en : false; }
        const inv = pipe.bgInv;
        for (let i = 0; i < n; i++) { const v = (inv ? 1 - fa[i] : fa[i]) * 255; d[i] = first ? v : d[i] * 0.4 + v * 0.6; }
        x.hair = buf;
      }
      try { if (r && r.close) r.close(); else if (ms) ms.forEach(m => m.close && m.close()); } catch (_) {}
    }
    return x;
  }
  function frame(pipe) {
    const { video, out, g, gl, glc } = pipe;
    if (video.readyState < 2 || !video.videoWidth) return;
    const t0 = performance.now();
    const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const W = Math.round(video.videoWidth * k), H = Math.round(video.videoHeight * k);
    if (out.width !== W || out.height !== H) { out.width = glc.width = W; out.height = glc.height = H; }
    const eff = current;
    // v118: no effect on: a plain copy is all that's needed (for your own preview and snapshots), which is far
    // lighter than the full graphics pass. The other person gets the camera's own video in this case.
    if (eff === 'none') { try { g.drawImage(video, 0, 0, W, H); } catch (_) {} return; }
    const look = LOOKS[eff] || LOOKS.none;
    let P = null, S = null, x = null;
    if (isFace(eff)) {
      if (!tracker) { if (!trackerFailed) loadTracker().catch(() => {}); }
      else {
        let r = null;
        try { const ts = Math.max(pipe.lastTs + 1, Math.round(t0)); pipe.lastTs = ts; r = tracker.detectForVideo(video, ts); } catch (_) {}
        const lm = r && r.faceLandmarks && r.faceLandmarks[0];
        if (lm) {
          // smooth the points we use so effects don't jitter
          if (!pipe.smooth) pipe.smooth = {};
          const sm = pipe.smooth; P = [];
          for (const i of USED) { const q = lm[i]; if (!q) continue; const o = sm[i]; sm[i] = o ? { x: o.x + (q.x - o.x) * 0.6, y: o.y + (q.y - o.y) * 0.6 } : { x: q.x, y: q.y }; P[i] = sm[i]; }
          const cats = r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories;
          S = {
            jaw: bs(cats, 'jawOpen'), blinkL: bs(cats, 'eyeBlinkLeft'), blinkR: bs(cats, 'eyeBlinkRight'),
            smileL: bs(cats, 'mouthSmileLeft'), smileR: bs(cats, 'mouthSmileRight'), frownL: bs(cats, 'mouthFrownLeft'), frownR: bs(cats, 'mouthFrownRight'),
            brow: bs(cats, 'browInnerUp'), wideL: bs(cats, 'eyeWideLeft'), wideR: bs(cats, 'eyeWideRight')
          };
          if (RESHAPE.has(eff)) { try { x = reshape(pipe, eff, P, W, H); } catch (_) { x = null; } }
        }
      }
    } else if (isHair(eff)) x = hairStep(pipe, video, t0);
    else if (isBg(eff)) x = bgStep(pipe, video, t0, W, H);
    try { gl.draw(video, look, t0, x); } catch (_) {}
    g.drawImage(glc, 0, 0, W, H);
    if (eff === 'avatar') { let f = null; try { f = P ? faceFrame(P, W, H) : null; if (f && !(f.w > 4)) f = null; } catch (_) { f = null; } drawAvatar(g, f, P, pipe.st, S, t0, W, H); }
    else if (P && !RESHAPE.has(eff)) drawFace(g, eff, P, W, H, pipe.st, S, t0);
    if (P && x && x.ice) drawIce(g, P, W, H, x.ice, t0);
    else if (!P && eff === 'morse' && pipe.st.m) drawMorseOnly(g, pipe.st, W);
    if (eff === 'telegram') drawTelegram(g, W, H, t0);
    // Too slow for face tracking on this device: switch it off rather than freeze the picture.
    const dt = performance.now() - t0;
    if ((isFace(eff) && tracker) || (isHair(eff) && hairSeg) || (isBg(eff) && personSeg)) {
      pipe.frames++; pipe.slow = pipe.slow * 0.95 + (dt > 70 ? 1 : 0) * 0.05;
      if (!FX.keepSlow && eff !== 'avatar' && pipe.frames > 90 && pipe.slow > 0.6) { pipe.frames = 0; pipe.slow = 0; set('none'); emit('slow'); }
    }
  }
  function drawFace(g, eff, P, W, H, st, S, t) {
    const f = faceFrame(P, W, H);
    if (!(f.w > 4)) return;
    if (eff === 'dog') drawDog(g, f, st, S, t);
    else if (eff === 'cat') drawCat(g, f, st, S, t);
    else if (eff === 'morse') drawMorse(g, f, st, S, t);
    else if (eff === 'aura') drawAura(g, f, st, S, t);
    else if (eff === 'deadline') drawDeadLine(g, f, st, S, t);
    else if (eff === 'hollow') drawHollow(g, f, st, S, t);
    else if (eff === 'doll') drawDoll(g, f, P, W, H, st, S, t);
  }
  // Diamonds set into the grill: small stones along the teeth, each catching the light now and then.
  function drawIce(g, P, W, H, amount, t) {
    const f = faceFrame(P, W, H); if (!(f.w > 4)) return;
    const pt = i => ({ x: P[i].x * W, y: P[i].y * H });
    const up = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308].map(pt), lo = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308].map(pt);
    const gap = Math.hypot(up[5].x - lo[5].x, up[5].y - lo[5].y);
    if (gap < f.w * 0.025) return;   // mouth closed: no teeth showing
    const along = (L, u) => { const k = u * (L.length - 1), i = Math.min(L.length - 2, Math.floor(k)), r = k - i; return { x: L[i].x + (L[i + 1].x - L[i].x) * r, y: L[i].y + (L[i + 1].y - L[i].y) * r }; };
    const D = { x: -f.R.y, y: f.R.x };   // "down the face", from the face's tilt
    const r = Math.max(1.5, f.w * (amount >= 1 ? 0.0105 : 0.0125));
    const stones = [];
    const row = (L, n, sgn, off) => { for (let i = 0; i < n; i++) { const u = 0.14 + 0.72 * (i + 0.5) / n, p = along(L, u); stones.push({ x: p.x + D.x * off * sgn, y: p.y + D.y * off * sgn, k: i * 1.7 + sgn * 3.1 }); } };
    const top = Math.min(gap * 0.5, f.w * 0.09);   // how much of the upper teeth shows
    if (amount >= 1 && gap > f.w * 0.07) { row(up, 8, 1, top * 0.32); row(up, 7, 1, top * 0.72); } else row(up, amount >= 1 ? 8 : 6, 1, top * 0.5);
    if (amount >= 1 && gap > f.w * 0.06) row(lo, 6, -1, Math.min(gap * 0.14, f.w * 0.03));
    g.save();
    g.beginPath(); [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95].forEach((i, k) => { const q = pt(i); k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }); g.closePath(); g.clip();
    for (const s of stones) {
      // setting, then the stone with its facets
      g.fillStyle = 'rgba(40,40,46,.55)'; g.beginPath(); g.arc(s.x, s.y, r * 1.18, 0, 7); g.fill();
      const gr = g.createRadialGradient(s.x - r * 0.3, s.y - r * 0.3, r * 0.1, s.x, s.y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#e4f1ff'); gr.addColorStop(0.8, '#9fb6d2'); gr.addColorStop(1, '#5d7088');
      g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.5, r * 0.12); g.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.moveTo(s.x + Math.cos(a) * r * 0.45, s.y + Math.sin(a) * r * 0.45); g.lineTo(s.x + Math.cos(a) * r * 0.95, s.y + Math.sin(a) * r * 0.95); }
      g.stroke();
      // a touch of rainbow "fire"
      g.fillStyle = ['rgba(255,120,160,.5)', 'rgba(120,200,255,.55)', 'rgba(255,230,120,.5)'][Math.floor(s.k * 3) % 3];
      g.beginPath(); g.arc(s.x + r * 0.35, s.y + r * 0.2, r * 0.22, 0, 7); g.fill();
    }
    g.restore();
    // sparkles: drawn outside the mouth so the flares can reach past the lips
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of stones) {
      const tw = Math.pow(Math.max(0, Math.sin(t * 0.0032 + s.k * 2.3)), 10);
      if (tw < 0.04) continue;
      const L = r * (2 + tw * 4.5), rot = Math.atan2(f.R.y, f.R.x) + 0.3;
      g.globalAlpha = tw;
      const gl2 = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.2); gl2.addColorStop(0, 'rgba(255,255,255,.95)'); gl2.addColorStop(1, 'rgba(200,230,255,0)');
      g.fillStyle = gl2; g.beginPath(); g.arc(s.x, s.y, r * 2.2, 0, 7); g.fill();
      g.fillStyle = '#ffffff';
      for (let k = 0; k < 4; k++) {
        const a = rot + k * Math.PI / 2, len = k % 2 ? L * 0.6 : L, wd = r * 0.28;
        g.beginPath(); g.moveTo(s.x + Math.cos(a) * len, s.y + Math.sin(a) * len);
        g.lineTo(s.x + Math.cos(a + Math.PI / 2) * wd, s.y + Math.sin(a + Math.PI / 2) * wd);
        g.lineTo(s.x - Math.cos(a + Math.PI / 2) * wd, s.y - Math.sin(a + Math.PI / 2) * wd); g.closePath(); g.fill();
      }
    }
    g.restore();
  }

  // ---------- Avatar: a cartoon character that copies your face, drawn over the whole picture ----------
  // Looks: skin, hair, eyes, top, background
  const AVA = [
    { skin: ['#a8693c', '#7a4524'], hair: '#24150e', style: 'curls', eye: '#4a2a12', top: '#f26a1c', bg: ['#6b4cff', '#2a1660'] },
    { skin: ['#f0c08a', '#cf955c'], hair: '#3b2a1a', style: 'buzz', eye: '#2f6db3', top: '#13a39a', bg: ['#2bc0e4', '#155e8a'], glasses: true },
    { skin: ['#c98a52', '#9a5f30'], hair: '#141010', style: 'bun', eye: '#3a2412', top: '#ff5c8a', bg: ['#ffb199', '#c94b6d'], hoops: true },
    { skin: ['#ffd9b8', '#e8ad84'], hair: '#d9a64e', style: 'waves', eye: '#2e8b57', top: '#27315e', bg: ['#ffb347', '#d1495b'] }
  ];
  function drawAvatar(g, f, P, st, S, t, W, H) {
    const L = AVA[opt.avatar || 0] || AVA[0], base = Math.min(W, H);
    // where the face is pointing and what it's doing, smoothed so the cartoon moves softly
    const a = st.av || (st.av = { yaw: 0, pitch: 0, roll: 0, jaw: 0, smile: 0, frown: 0, bl: 0, br: 0, brow: 0, wide: 0, gx: 0, gy: 0, cx: W / 2, cy: H * 0.46, seen: 0 });
    const lerp = (k, v, q) => { a[k] += (v - a[k]) * q; };
    if (f && P) {
      const nose = f.p(1), pr = (q, R) => (q.x - f.C.x) * R.x + (q.y - f.C.y) * R.y;
      const yaw = clamp(pr(nose, f.R) / f.w * 2.4, -1, 1);
      const up = Math.hypot(nose.x - f.top.x, nose.y - f.top.y), dn = Math.hypot(f.chin.x - nose.x, f.chin.y - nose.y);
      const pitch = clamp((up / (dn || 1) - 1.05) * 1.6, -1, 1);
      // where the eyes are looking: the iris between the eye's corners
      const gz = (ctr, c1, c2) => { const A = f.p(c1), B = f.p(c2), I = f.p(ctr); if (!A || !B || !I) return 0; const ax = B.x - A.x, ay = B.y - A.y, l = ax * ax + ay * ay || 1; return ((I.x - A.x) * ax + (I.y - A.y) * ay) / l - 0.5; };
      const gx = P[468] && P[473] ? clamp((gz(468, 33, 133) + gz(473, 362, 263)) * 2.2, -1, 1) : 0;
      lerp('yaw', yaw, 0.45); lerp('pitch', pitch, 0.4); lerp('roll', f.roll, 0.45); lerp('gx', gx, 0.5);
      lerp('cx', W / 2 + (f.C.x - W / 2) * 0.35, 0.25); lerp('cy', H * 0.47 + (f.C.y - H * 0.45) * 0.25, 0.25);
      if (S) { lerp('jaw', clamp((S.jaw - 0.04) * 1.6, 0, 1), 0.6); lerp('smile', clamp((S.smileL + S.smileR) / 2 * 1.4, 0, 1), 0.45); lerp('frown', clamp((S.frownL + S.frownR) / 2 * 2, 0, 1), 0.4);
        lerp('bl', clamp((S.blinkL - 0.25) * 2, 0, 1), 0.75); lerp('br', clamp((S.blinkR - 0.25) * 2, 0, 1), 0.75); lerp('brow', clamp(S.brow * 1.5, 0, 1), 0.4); lerp('wide', clamp(((S.wideL + S.wideR) / 2 - 0.1) * 2, 0, 1), 0.4); }
      a.seen = t;
    } else {
      // can't see a face: settle back to neutral and sway gently, never showing the camera
      for (const k of ['yaw', 'pitch', 'jaw', 'smile', 'frown', 'brow', 'wide', 'gx']) lerp(k, 0, 0.08);
      lerp('roll', Math.sin(t / 1400) * 0.05, 0.05);
      const bp = (t % 4200) / 4200; a.bl = a.br = bp > 0.96 ? 1 : 0;
    }
    // background
    const bg = g.createRadialGradient(W * 0.5, H * 0.35, base * 0.1, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.65);
    bg.addColorStop(0, L.bg[0]); bg.addColorStop(1, L.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.12; g.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) { const x = ((i * 0.618 + t / 60000) % 1) * W, y = ((i * 0.381) % 1) * H; g.beginPath(); g.arc(x, y, base * (0.02 + (i % 4) * 0.012), 0, 7); g.fill(); }
    g.restore();
    const r = base * 0.2, cx = a.cx, cy = a.cy, yw = a.yaw, sx = yw * r * 0.32;
    const skin = c => { const gr = g.createRadialGradient(-r * 0.3 + sx, -r * 0.35, r * 0.15, 0, 0, r * 1.1); gr.addColorStop(0, L.skin[0]); gr.addColorStop(1, L.skin[1]); return gr; };
    // body: hoodie shoulders under the head
    g.save(); g.translate(cx + yw * r * 0.12, cy); g.rotate(a.roll * 0.35);
    g.fillStyle = L.top; g.beginPath(); g.moveTo(-r * 1.55, r * 2.6); g.quadraticCurveTo(-r * 1.5, r * 1.15, -r * 0.55, r * 1.02); g.lineTo(r * 0.55, r * 1.02); g.quadraticCurveTo(r * 1.5, r * 1.15, r * 1.55, r * 2.6); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.ellipse(0, r * 1.05, r * 0.5, r * 0.18, 0, 0, 7); g.fill();
    g.fillStyle = skin(); g.fillRect(-r * 0.24, r * 0.6, r * 0.48, r * 0.46);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = r * 0.035; g.lineCap = 'round';
    for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(s2 * r * 0.22, r * 1.12); g.lineTo(s2 * r * 0.24, r * 1.5); g.stroke(); }
    g.restore();
    // head
    g.save(); g.translate(cx, cy + a.pitch * r * 0.08); g.rotate(a.roll);
    const hairBack = () => {
      g.fillStyle = L.hair;
      if (L.style === 'curls') { const rr = rng(11); for (let i = 0; i < 26; i++) { const an = Math.PI + (i / 25) * Math.PI * 1.0 - 0.1, d = r * (1.02 + rr() * 0.12); g.beginPath(); g.arc(Math.cos(an) * d * 1.05 + sx * 0.3, Math.sin(an) * d * 0.95 - r * 0.08, r * (0.26 + rr() * 0.08), 0, 7); g.fill(); }
        for (const s2 of [-1, 1]) { g.beginPath(); g.ellipse(s2 * r * 0.98, r * 0.15, r * 0.24, r * 0.42, 0, 0, 7); g.fill(); } }
      if (L.style === 'waves') { g.beginPath(); g.moveTo(-r * 1.0, -r * 0.2); g.bezierCurveTo(-r * 1.25, r * 0.6, -r * 1.1, r * 1.3, -r * 0.7, r * 1.5); g.lineTo(r * 0.7, r * 1.5); g.bezierCurveTo(r * 1.1, r * 1.3, r * 1.25, r * 0.6, r * 1.0, -r * 0.2); g.closePath(); g.fill(); }
      if (L.style === 'bun') { g.beginPath(); g.arc(sx * 0.4, -r * 1.12, r * 0.34, 0, 7); g.fill(); }
    };
    hairBack();
    // ears (the far one tucks behind as the head turns)
    g.fillStyle = skin();
    for (const s2 of [-1, 1]) { const vis = 1 - Math.max(0, s2 * yw) * 0.9; if (vis < 0.15) continue; g.beginPath(); g.ellipse(s2 * r * 0.86 + sx * 0.4, r * 0.05, r * 0.14 * vis, r * 0.2, 0, 0, 7); g.fill();
      if (L.hoops) { g.strokeStyle = '#f5c518'; g.lineWidth = r * 0.03; g.beginPath(); g.arc(s2 * r * 0.88 + sx * 0.4, r * 0.32, r * 0.1, 0, 7); g.stroke(); } }
    g.beginPath(); g.ellipse(sx * 0.15, 0, r * 0.86, r, 0, 0, 7); g.fill();
    // cheeks when smiling
    if (a.smile > 0.15) { g.fillStyle = `rgba(255,90,110,${0.28 * a.smile})`; for (const s2 of [-1, 1]) { g.beginPath(); g.ellipse(s2 * r * 0.52 + sx, r * 0.28, r * 0.17, r * 0.1, 0, 0, 7); g.fill(); } }
    // eyes
    const open = (b) => clamp(1 - b, 0, 1) * (1 + a.wide * 0.3 - a.smile * 0.25);
    for (const [s2, b] of [[-1, a.br], [1, a.bl]]) {
      const ex = s2 * r * 0.34 + sx * (1 + s2 * yw * 0.2), ey = -r * 0.02 - a.pitch * r * 0.05, ew = r * 0.17 * (1 - Math.max(0, s2 * yw) * 0.25), eh = r * 0.19 * open(b);
      if (eh < r * 0.03) { g.strokeStyle = '#2a1a12'; g.lineWidth = r * 0.04; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - ew, ey); g.quadraticCurveTo(ex, ey + r * 0.06, ex + ew, ey); g.stroke(); continue; }
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, 0, 7); g.fill();
      g.save(); g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, 0, 7); g.clip();
      const ix = ex + (a.gx * 0.55 + yw * 0.25) * ew, iy = ey - a.pitch * eh * 0.3;
      g.fillStyle = L.eye; g.beginPath(); g.arc(ix, iy, r * 0.11, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(ix, iy, r * 0.055, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ix - r * 0.035, iy - r * 0.04, r * 0.03, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = '#2a1a12'; g.lineWidth = r * 0.028; g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      if (L.glasses) { g.strokeStyle = '#1d1d1f'; g.lineWidth = r * 0.04; g.beginPath(); g.roundRect(ex - r * 0.24, ey - r * 0.19, r * 0.48, r * 0.36, r * 0.1); g.stroke(); }
    }
    if (L.glasses) { g.strokeStyle = '#1d1d1f'; g.lineWidth = r * 0.04; g.beginPath(); g.moveTo(-r * 0.1 + sx, -r * 0.04); g.quadraticCurveTo(sx, -r * 0.09, r * 0.1 + sx, -r * 0.04); g.stroke(); }
    // eyebrows: up when surprised, down and in when frowning
    g.strokeStyle = L.hair === '#d9a64e' ? '#a87a32' : L.hair; g.lineWidth = r * 0.06; g.lineCap = 'round';
    for (const s2 of [-1, 1]) { const bx = s2 * r * 0.34 + sx, by = -r * 0.3 - a.brow * r * 0.1 - a.wide * r * 0.05 + a.frown * r * 0.03;
      g.beginPath(); g.moveTo(bx - s2 * r * 0.15, by + a.frown * r * 0.05 - a.brow * r * 0.03); g.quadraticCurveTo(bx, by - r * 0.05, bx + s2 * r * 0.14, by + r * 0.02); g.stroke(); }
    // nose
    g.strokeStyle = 'rgba(80,40,20,.45)'; g.lineWidth = r * 0.03; g.beginPath(); g.moveTo(sx * 1.25 - r * 0.04, r * 0.2); g.quadraticCurveTo(sx * 1.25, r * 0.25, sx * 1.25 + r * 0.05, r * 0.2); g.stroke();
    // mouth: opens when you talk, corners follow your smile or frown
    const mx = sx * 1.1, my = r * 0.47 - a.pitch * r * 0.04, mw = r * (0.24 + a.smile * 0.1 - a.jaw * 0.04), corner = -a.smile * r * 0.09 + a.frown * r * 0.09, op = a.jaw * r * 0.4;
    if (op > r * 0.03) {
      g.fillStyle = '#5a1020'; g.beginPath(); g.moveTo(mx - mw, my + corner); g.quadraticCurveTo(mx, my - op * 0.15 + corner * 0.3, mx + mw, my + corner); g.quadraticCurveTo(mx, my + op * 1.2, mx - mw, my + corner); g.fill();
      g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(mx - mw, my - op * 0.3 + corner * 0.3, mw * 2, op * 0.32);
      g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(mx, my + op * 0.95, mw * 0.55, op * 0.4, 0, 0, 7); g.fill(); g.restore();
    } else {
      g.strokeStyle = '#5a1020'; g.lineWidth = r * 0.045; g.lineCap = 'round'; g.beginPath(); g.moveTo(mx - mw, my + corner); g.quadraticCurveTo(mx, my - corner * 1.2, mx + mw, my + corner); g.stroke();
    }
    // hair on top
    g.fillStyle = L.hair;
    if (L.style === 'curls') { const rr = rng(5); for (let i = 0; i < 18; i++) { const u = i / 17, x = -r * 0.85 + u * r * 1.7 + sx * 0.4, y = -r * 0.82 + Math.pow(Math.abs(u - 0.5) * 2, 2) * r * 0.42 - rr() * r * 0.1; g.beginPath(); g.arc(x, y, r * (0.2 + rr() * 0.08), 0, 7); g.fill(); } }
    if (L.style === 'buzz') { g.save(); g.beginPath(); g.ellipse(sx * 0.15, -r * 0.04, r * 0.92, r * 1.06, 0, 0, 7); g.clip();
      g.beginPath(); g.moveTo(-r, -r * 1.2); g.lineTo(r, -r * 1.2); g.lineTo(r, -r * 0.18); g.quadraticCurveTo(r * 0.7, -r * 0.5, sx * 0.3, -r * 0.55); g.quadraticCurveTo(-r * 0.7, -r * 0.5, -r, -r * 0.18); g.closePath(); g.fill(); g.restore();
      }
    if (L.style === 'bun') { g.beginPath(); g.ellipse(sx * 0.2, -r * 0.45, r * 0.9, r * 0.6, 0, Math.PI, 0); g.quadraticCurveTo(r * 0.3 + sx * 0.4, -r * 0.5, sx * 0.1, -r * 0.62); g.quadraticCurveTo(-r * 0.4, -r * 0.48, -r * 0.9 + sx * 0.2, -r * 0.45); g.fill(); }
    if (L.style === 'waves') { g.beginPath(); g.moveTo(-r * 0.95 + sx * 0.2, r * 0.1); g.bezierCurveTo(-r * 1.0, -r * 1.05, r * 1.0, -r * 1.05, r * 0.95 + sx * 0.2, r * 0.1); g.bezierCurveTo(r * 0.75, -r * 0.4, r * 0.2 + sx * 0.4, -r * 0.55, -r * 0.15 + sx * 0.4, -r * 0.62); g.bezierCurveTo(-r * 0.5, -r * 0.4, -r * 0.8, -r * 0.3, -r * 0.95 + sx * 0.2, r * 0.1); g.fill(); }
    g.restore();
    // a small note when the camera can't see a face (the cartoon keeps showing; the camera never does)
    if (!f && t - a.seen > 1500) { g.save(); g.fillStyle = 'rgba(0,0,0,.35)'; const tw = base * 0.06; g.beginPath(); g.arc(W - tw * 1.2, tw * 1.2, tw * 0.7, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = tw * 0.12; g.beginPath(); g.arc(W - tw * 1.2, tw * 1.2, tw * 0.35, 0, 7); g.stroke(); g.beginPath(); g.moveTo(W - tw * 1.55, tw * 0.85); g.lineTo(W - tw * 0.85, tw * 1.55); g.stroke(); g.restore(); }
  }

  function drawMorseOnly(g, st, W) {
    // keep sparks flying for a moment if the face is lost
    const f = { w: W * 0.3 };
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const p of st.m.parts) { p.x += p.vx; p.y += p.vy; p.life -= 0.02; if (p.life <= 0) continue; g.globalAlpha = p.life; g.fillStyle = '#ffd38a'; g.beginPath(); g.arc(p.x, p.y, f.w * 0.016, 0, Math.PI * 2); g.fill(); }
    st.m.parts = st.m.parts.filter(p => p.life > 0); g.restore();
  }

  function emit(type, data) { for (const fn of listeners) { try { fn(type, data); } catch (_) {} } }
  function set(id) {
    if (!EFFECTS.find(e => e.id === id)) id = 'none';
    current = id;
    for (const p of pipes) { p.st = {}; p.smooth = null; p.hairBuf = null; p.bgKey = ''; p.bgInv = null; p.frames = 0; p.slow = 0; }
    emit('change', id);
    if (isFace(id) && !tracker) { emit('loading', true); loadTracker().then(() => emit('loading', false), () => emit('loading', false)); }
    if (isHair(id) && !hairSeg) { emit('loading', true); loadHair().then(() => emit('loading', false), () => emit('loading', false)); }
    if (isBg(id) && !personSeg) { emit('loading', true); loadPerson().then(() => emit('loading', false), () => emit('loading', false)); }
    return id;
  }
  // Pick one of an effect's options (e.g. which eye color).
  function setOpt(id, i) {
    const e = EFFECTS.find(x => x.id === id); if (!e || !e.opts) return 0;
    opt[id] = ((i % e.opts.length) + e.opts.length) % e.opts.length; emit('opt', { id, i: opt[id] }); return opt[id];
  }
  // A still photo from a pipeline, as a JPEG blob.
  function snapshot(track) {
    const pipe = track && track._fxPipe; if (!pipe) return Promise.resolve(null);
    // Copy the frame first: asking the live, streamed canvas for a picture can stall on a busy device.
    const c = document.createElement('canvas'); c.width = pipe.out.width; c.height = pipe.out.height;
    try { c.getContext('2d').drawImage(pipe.out, 0, 0); } catch (_) { return Promise.resolve(null); }
    return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', 0.92));
  }

  const ok = (() => {
    try { const c = document.createElement('canvas'); return !!(c.captureStream && (c.getContext('webgl') || c.getContext('experimental-webgl')) && window.MediaStream); } catch (_) { return false; }
  })();
  const FX = window.TelegrfFX = {
    ok, EFFECTS, wrap, set, snapshot, setOpt, opt: id => opt[id] || 0, isHair, isBg,
    setBgPhoto: img => { bgPhoto = img || null; for (const p of pipes) p.bgKey = ''; },
    get hasBgPhoto() { return !!bgPhoto; },
    get current() { return current; },
    isFace, on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    preload: () => loadTracker().catch(() => {}),
    caption: null, model: null, mpBase: null, hairModel: null, personModel: null,
    _debug: { drawFace, drawIce, drawAvatar, faceFrame, LOOKS, FS, setOpt: (id, i) => setOpt(id, i) }
  };
})();
