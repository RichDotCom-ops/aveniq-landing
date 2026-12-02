import {createExport} from './export.js';
import {createShare} from './share.js';
import {createMenus} from './menus.js';
const AQ=window.AQ;
if(AQ&&AQ.hooks){const exp=createExport(AQ),share=createShare(AQ,exp);createMenus(AQ,exp,share);AQ.hooks.exportMd=exp.md}
