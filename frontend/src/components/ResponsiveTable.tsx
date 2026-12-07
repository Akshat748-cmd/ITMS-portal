import { Children, cloneElement, isValidElement, type HTMLAttributes, type ReactNode, type ReactElement } from "react";
import clsx from "clsx";
type NodeProps={children?:ReactNode;"data-label"?:string};
function text(node:ReactNode):string {
 return Children.toArray(node).map(n=>typeof n==='string'||typeof n==='number'?String(n):isValidElement<NodeProps>(n)?text(n.props.children):'').join(' ').trim();
}
/** Keep the table on wide screens; turn each record into labelled fields on narrow screens. */
export default function ResponsiveTable({children,className,...rest}:HTMLAttributes<HTMLTableElement>){
 const sections=Children.toArray(children);
 const head=sections.find(n=>isValidElement(n)&&n.type==='thead') as ReactElement<NodeProps>|undefined;
 const headerRow=head?Children.toArray(head.props.children).find(n=>isValidElement(n)&&n.type==='tr') as ReactElement<NodeProps>|undefined:undefined;
 const labels=headerRow?Children.toArray(headerRow.props.children).map(c=>isValidElement<NodeProps>(c)?text(c.props.children):''):[];
 const body=(section:ReactElement<NodeProps>)=>cloneElement(section,{},Children.map(section.props.children,row=>{
  if(!isValidElement<NodeProps>(row)||row.type!=='tr')return row;
  return cloneElement(row,{},Children.map(row.props.children,(cell,index)=>isValidElement<NodeProps>(cell)&&cell.type==='td'?cloneElement(cell,{'data-label':labels[index]||undefined}):cell));
 }));
 return <table {...rest} className={clsx('responsive-table',className)}>{sections.map(n=>isValidElement<NodeProps>(n)&&n.type==='tbody'?body(n):n)}</table>;
}
