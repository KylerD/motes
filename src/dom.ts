/** The page's elements by id. They are all in index.html, so one that is missing is a mistake there. */
export const $ = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
// The page refreshes several times a second; writing only what changed leaves the DOM alone the rest of the time.
export const setText = (id:string,value:string) => {const element=$(id);if(element.textContent!==value)element.textContent=value;};
export const setAttribute = (element:Element,name:string,value:string) => {if(element.getAttribute(name)!==value)element.setAttribute(name,value);};
