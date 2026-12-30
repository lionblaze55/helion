// Loads the DOM-free game files into one object for the Node tests.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = ['sim', 'maps', 'campaign', 'voyage', 'bots', 'files'].map(f => fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8')).join('\n');
module.exports = vm.runInThisContext('(()=>{' + src + ';return {Sim,Maps,Campaign,Voyage,Bots,Files,RULES,BEAT,TPS,KIND,ATT,CROWD}})()');
