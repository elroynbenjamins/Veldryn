import type {ClassId} from './types';

/** Both constraints apply when present. An empty explicit allowlist fails closed.
 * Missing allowlists retain historical single-class/unrestricted behavior.
 */
export function equipmentClassCompatible(item:{classRestriction?:ClassId|null;classRestrictions?:readonly ClassId[]|null},classId:string|undefined):boolean{
 if(item.classRestriction&&item.classRestriction!==classId)return false;
 return item.classRestrictions==null||classId!==undefined&&item.classRestrictions.some(allowed=>allowed===classId);
}
