import {StoreZipWriter} from '../src/store-zip.js';

const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const xdr='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const content='application/vnd.openxmlformats-officedocument.';
const xml=text=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+text;
const escapes={'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'};
function escape(value) {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu,'')
    .replace(/_x([0-9a-f]{4})_/gi,'_x005F_x$1_').replace(/[&<>"']/g,c=>escapes[c]);
}
const links=rows=>`<Relationships xmlns="${pkg}">${rows.map(([kind,path],i)=>
  `<Relationship Id="rId${i+1}" Type="${rel}/${kind}" Target="${path}"/>`).join('')}</Relationships>`;
const headers=['账号','视频文案','发布时间（北京时间）','时长（秒）','播放','点赞','评论','分享','分享链接','封面'];
const widths=[24,43,26,15,15,14,14,14,49,16];
const coordinate=(col,row)=>String.fromCharCode(col+65)+row;
const style=`<styleSheet xmlns="${main}">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF182B48"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF1D3D73"/><bgColor indexed="64"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFF2F6FB"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1"><alignment horizontal="center" vertical="center"/></xf>
    ${[0,3].map(fill=>[false,true].map(numeric=>`<xf numFmtId="${numeric?3:0}" fontId="0" fillId="${fill}" borderId="0" xfId="0" applyFill="1" applyAlignment="1" applyNumberFormat="1">
      <alignment horizontal="${numeric?'right':'left'}" vertical="center" wrapText="1" indent="1"/></xf>`).join('')).join('')}
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});

function sheetRow(values,row) {
  const cells=values.map((value,col)=>{
    const num=typeof value==='number';
    const style=row===1?1:2+row%2*2+Number(num);
    const attrs=`r="${coordinate(col,row)}" s="${style}"`;
    // Never emit formulas, clickable links, or external image references.
    if(value==null||value==='')return `<c ${attrs}/>`;
    if(num&&Number.isSafeInteger(value))return `<c ${attrs}><v>${value}</v></c>`;
    return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
  });
  return `<row r="${row}" ht="${row===1?26:88}" customHeight="1">${cells.join('')}</row>`;
}

function picture(row,id) {
  return `<xdr:oneCellAnchor><xdr:from>
    <xdr:col>9</xdr:col><xdr:colOff>171450</xdr:colOff><xdr:row>${row-1}</xdr:row><xdr:rowOff>57150</xdr:rowOff>
  </xdr:from><xdr:ext cx="561975" cy="999490"/>
  <xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="视频封面 ${row-1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>
  <xdr:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
  <xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
}

// The ten data fields are documented independently from the local workbook
// presentation. One row represents one video of the active account selection.
export async function videoWorkbook(batch,sorted,coverBytes,signal) {
  if(!batch?.done||!batch.total||!Array.isArray(sorted)||sorted.length!==batch.total||
    sorted.length!==batch.entries?.length||new Set(sorted).size!==sorted.length)
    throw new Error('请等全部视频读完后再导出。');
  const known=new Set(batch.entries);
  if(sorted.some(v=>!known.has(v)))throw new Error('账号范围已变化，请重新选择。');
  const archive=new StoreZipWriter();
  const encoder=new TextEncoder();
  const put=(path,text)=>archive.add(path,encoder.encode(xml(text)));
  const rows=[sheetRow(headers,1)],images=[],media=[];
  for(const [index,v] of sorted.entries()) {
    signal?.throwIfAborted();
    const bytes=v.cover===null?null:await coverBytes(v,index);
    signal?.throwIfAborted();
    const type=bytes instanceof Uint8Array&&bytes.length>=8&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
    rows.push(sheetRow([v.accountName,v.caption,v.createdAt?date.format(v.createdAt).replaceAll('/','-'):null,
      v.durationSec,v.views,v.likes,v.comments,v.shares,v.shareUrl,type?null:'—'],index+2));
    if(type){
      const id=images.length+1,name='preview'+id+'.png';
      archive.add('xl/media/'+name,bytes);
      images.push(picture(index+2,id));
      media.push(['image','../media/'+name]);
    }
  }
  const withImages=images.length>0;
  const override=(part,kind)=>`<Override PartName="/${part}" ContentType="${content}${kind}+xml"/>`;
  put('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
    ${override('xl/workbook.xml','spreadsheetml.sheet.main')}${override('xl/worksheets/sheet1.xml','spreadsheetml.worksheet')}
    ${override('xl/styles.xml','spreadsheetml.styles')}${withImages?override('xl/drawings/drawing1.xml','drawing'):''}</Types>`);
  put('_rels/.rels',links([['officeDocument','xl/workbook.xml']]));
  put('xl/workbook.xml',`<workbook xmlns="${main}" xmlns:r="${rel}">
    <sheets><sheet name="视频数据" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  put('xl/_rels/workbook.xml.rels',links([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]));
  put('xl/styles.xml',style);
  put('xl/worksheets/sheet1.xml',`<worksheet xmlns="${main}" xmlns:r="${rel}">
    <dimension ref="A1:J${rows.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">
    <pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>
    <cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>
    <sheetData>${rows.join('')}</sheetData><autoFilter ref="A1:J${rows.length}"/>
    ${withImages?'<drawing r:id="rId1"/>':''}</worksheet>`);
  if(withImages) {
    put('xl/worksheets/_rels/sheet1.xml.rels',links([['drawing','../drawings/drawing1.xml']]));
    put('xl/drawings/drawing1.xml',`<xdr:wsDr xmlns:xdr="${xdr}" xmlns:a="${drawing}" xmlns:r="${rel}">${images.join('')}</xdr:wsDr>`);
    put('xl/drawings/_rels/drawing1.xml.rels',links(media));
  }
  const result=archive.finish();
  return result.slice(0,result.size,content+'spreadsheetml.sheet');
}
