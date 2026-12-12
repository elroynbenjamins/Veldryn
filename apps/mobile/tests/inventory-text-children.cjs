const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

const file=path.join(__dirname,'../src/screens/InventoryScreen.tsx');
const source=fs.readFileSync(file,'utf8');
const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const invalid=[];
function visit(node){
 if(ts.isJsxText(node)){
  // JSX preserves same-line spaces between elements as a text child.
  const rendered=node.text.trim()||(!node.text.includes('\n')?node.text:'');
  if(rendered){
   let parent=node.parent;
   while(parent&&!ts.isJsxElement(parent))parent=parent.parent;
   const tag=parent?.openingElement.tagName.getText(tree);
   if(tag!=='Text'&&tag!=='SectionHeadingV2')
    invalid.push(`${tree.getLineAndCharacterOfPosition(node.pos).line+1}: ${JSON.stringify(node.text)} in ${tag}`);
  }
 }
 ts.forEachChild(node,visit);
}
visit(tree);
assert.deepEqual(invalid,[],'Inventory must not render raw strings inside native Views');
console.log('Inventory JSX has no native View text children');
