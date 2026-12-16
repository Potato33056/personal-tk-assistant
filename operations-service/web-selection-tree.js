import {operationsEscape as escape} from '../src/operations-ui.js';
import {thaiCategories} from './web-selection-th.js';

// Positions only distinguish equal labels in this copy of the menu. They are
// never sent to the service or interpreted as platform category identifiers.
let index;
function thaiTree() {
  if(index)return index;
  const nodes=new Map();
  function branch(items,prefix='',depth=0) {
    return items.map((item,i)=>{
      const [label,sub]=Array.isArray(item)?item:[item,[]];
      const key=prefix+i;
      const children=branch(sub,key+'.',depth+1);
      const leaves=children.length?children.flatMap(node=>node.leaves):[key];
      const node={key,label,depth,children,leaves};
      nodes.set(key,node);
      return node;
    });
  }
  index={roots:branch(thaiCategories),nodes};
  return index;
}

export function selectionCategories() {
  const {roots,nodes}=thaiTree();
  const checked=new Set(),opened=new Set(),foldedMatches=new Set();
  let term='';
  function search(value) {
    term=value.trim();
    foldedMatches.clear();
  }
  function toggle(key) {
    if(!nodes.get(key)?.children.length)return;
    const state=term?foldedMatches:opened;
    if(state.has(key))state.delete(key);
    else state.add(key);
  }
  function select(key,on) {
    const node=nodes.get(key);
    if(!node)return;
    for(const id of node.leaves) {
      if(on)checked.add(id);
      else checked.delete(id);
    }
    if(term) {
      // Keep the edited row reachable when a filtered selection clears search.
      const path=key.split('.');
      while(path.length>1) {path.pop();opened.add(path.join('.'));}
      search('');
    }
  }
  function rows() {
    const found=[];
    function visit(node,full) {
      const {key,label,depth,children,leaves}=node;
      const match=full||label.includes(term);
      const expand=term?!foldedMatches.has(key):opened.has(key);
      const pos=found.length;
      if(!match&&!children.length)return;
      let n=0;
      for(const id of leaves)if(checked.has(id))n++;
      found.push({key,label,depth,checked:n===leaves.length,partial:n>0&&n<leaves.length,
        expanded:children.length?expand:null});
      if(expand||!match)for(const child of children)visit(child,match);
      if(!match&&pos+1===found.length)found.pop();
      else if(!expand)found.length=pos+1;
    }
    for(const node of roots)visit(node,!term);
    return found;
  }
  // Snapshot the current selection locally. Never post these menu positions
  // as merchant category identifiers, even for the sample board.
  function filter(){
    if(!checked.size)return null;
    const chosen=new Set(checked);
    const allowed=new Set();
    for(const n of nodes.values()){
      if(n.depth!==2||!chosen.has(n.key))continue;
      const parent=nodes.get(n.key.slice(0,n.key.lastIndexOf('.')));
      if(parent.children.filter(c=>c.label===n.label).length===1)allowed.add(JSON.stringify([parent.label,n.label]));
    }
    return category=>category!==null&&allowed.has(JSON.stringify(category));
  }
  return {rows,search,select,toggle,filter,labels:()=>[...checked].map(key=>nodes.get(key).label),
    clear(){checked.clear();opened.clear();search('');}};
}

export function categoryRows(rows) {
  return rows.map(({key,label,depth,checked,partial,expanded})=>{
    const name=escape(label);
    const button=expanded==null?'':`<button type="button" data-category-branch="${key}" aria-expanded="${expanded}"
      aria-label="${expanded?'收起':'展开'}${name}"></button>`;
    return `<div class="selection-category-row" data-depth="${depth}">${button}
      <label><input type="checkbox" data-category-key="${key}"${checked?' checked':''}${partial?' data-partial':''} name="categoryLabel" value="${name}">${name}</label></div>`;
  }).join('');
}
