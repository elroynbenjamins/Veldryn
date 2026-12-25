/** Technical texts of the server, the database or the network library. Players must never see them. */
const CODE=/^[A-Za-z0-9]+(?:_[A-Za-z0-9]+)+(?::.*)?$/;
const DATABASE=/violates|duplicate key|permission denied|relation "|column "|syntax (?:error|for type)|does not exist|schema cache|statement timeout|deadlock detected|could not serialize|\bJWT\b|\bPGRST|unexpected token/i;
export function isTechnicalError(message:string){return CODE.test(message.trim())||DATABASE.test(message);}
/** The message of an error when it is written for people, otherwise the translated fallback of the screen. */
export function readableError(error:unknown,fallback:string):string{
 const message=error instanceof Error?error.message.trim():'';
 return message&&!isTechnicalError(message)?message:fallback;
}
