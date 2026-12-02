import test from 'node:test';
import assert from 'node:assert/strict';
import {adjustTrimScores} from '../src/duohong-shell-trim.js';

const lip={l:4,t:4,w:36,h:36,s:.90};
const baseWindow={l:4,t:4,r:40,b:40};
const geometry=(plate,clear,band)=>({window:baseWindow,trim:{lip,plate:{s:plate},clear:{s:clear},band}});
const ring=geometry(.4,.9,{s:.8,bright:225,supported:true});
const plain=geometry(.4,.9);

test('preserves the complete incoming order without a supported shape or arc',()=>{
  const original=[.14,.35,.70], refs=[ring,plain,plain];
  const noArc=geometry(.4,.9,{s:1,bright:225,supported:false});
  for (const query of [plain,noArc,{...ring,wallet:true},null]) {
    assert.equal(adjustTrimScores(query,refs,[['ring'],[],[]],original),original);
  }
});

test('pale arc requires corroborated query segments and an actual reference ring',()=>{
  const original=[.5,.5,.5,.5];
  const dim=geometry(.4,.9,{s:.8,bright:78,supported:true});
  const scores=adjustTrimScores(ring,[plain,ring,ring,dim],[[],['ring'],[],['ring']],original);
  assert.ok(scores[1]<.5);
  assert.deepEqual([scores[0],scores[2],scores[3]],[.5,.5,.5]);
  assert.deepEqual(adjustTrimScores({...ring,ring:1},[ring,ring],[['ring'],[]],[.4,.5]),[.4,.5]);
});

test('confident square camera windows compare measured dimensions and leave unseen references alone',()=>{
  const query=geometry(.90,.25);
  const wide={trim:{...query.trim,lip:{...lip,w:65,h:25}}};
  const scores=adjustTrimScores(query,[wide,query,null],[[],[],[]],[.45,.46,.32]);
  assert.ok(scores[1]<scores[0]);
  assert.equal(scores[2],.32);
});

test('a broad, shadowed lip compares trim profiles only when the query supports that edge',()=>{
  const edge={low:25,strength:77,width:2,dark:60};
  const query={...plain,window:{l:1,t:2,r:73,b:40},trim:{...plain.trim,edge}};
  const different={trim:{...plain.trim,edge:{low:150,strength:0,width:8,dark:0}}};
  const base=[.40,.41];
  const scores=adjustTrimScores(query,[different,query],[[],[]],base);
  assert.ok(scores[1]<scores[0]);
  assert.equal(adjustTrimScores({...query,window:baseWindow},[different,query],[[],[]],base),base);
});

test('optical ring comparison uses thickness and brightness only for visible catalogue rings',()=>{
  const optical={s:.7,brightness:210,chroma:7,ratio:.12,dispersion:3,contrast:75};
  const query={...plain,ring:.65,trim:{...plain.trim,optical}};
  const wrong={trim:{...plain.trim,optical:{...optical,brightness:40,ratio:.03,chroma:85,dispersion:60,contrast:-75}}};
  const base=[.5,.5,.5], refs=[wrong,query,query], attrs=[['ring'],['ring'],[]];
  const scores=adjustTrimScores(query,refs,attrs,base);
  assert.ok(scores[1]<scores[0]);
  assert.equal(scores[2],base[2]);
  assert.equal(adjustTrimScores({...query,ring:.1},refs,attrs,base),base);
});

test('the same two annular lens profiles match in either detection order',()=>{
  const lens=level=>({profile:Array(9).fill(level),gradient:Array(9).fill(level),spread:Array(9).fill(level)});
  const a=lens(.15),b=lens(.45),other=lens(1);
  const withPair=(lenses)=>({...plain,lensWeight:.65,trim:{...plain.trim,collars:lenses}});
  const query=withPair([a,b]),refs=[withPair([b,a]),withPair([a,b]),withPair([other,other])];
  const base=[.4,.4,.4];
  const scores=adjustTrimScores(query,refs,[[],[],[]],base);
  assert.equal(scores[0],scores[1]);
  assert.ok(scores[1]<scores[2]);
  assert.equal(adjustTrimScores({...query,lensWeight:0},refs,[[],[],[]],base),base);
});
