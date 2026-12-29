/* 只支持金额的加减。按分运算，键盘与点按走同一个解析入口。 */
(function (A) {
  'use strict';
  const maxCents = 9999999999;
  function cents(source) {
    const text = source.trim().replace(/−/g,'-');
    if (!text || text.length > 96 || !/^\d{1,8}(?:\.\d{1,2})?(?:[+-]\d{1,8}(?:\.\d{1,2})?)*$/.test(text)) {
      throw Error('请填写金额，每项最多两位小数。加减号后也需要数字。');
    }
    let sum = 0;
    for (const part of text.match(/[+-]?[\d.]+/g)) {
      const [yuan,fraction=''] = part.replace(/^[+-]/,'').split('.');
      const value = Number(yuan)*100+Number(fraction.padEnd(2,'0'));
      sum += part.startsWith('-') ? -value : value;
    }
    if (sum<=0 || sum>maxCents) throw Error('合计金额须在 0.01 至 99,999,999.99 元之间。');
    return sum;
  }
  function key(text,value) {
    if (value==='C') return '';
    if (value==='back') return text.slice(0,-1);
    if (value==='=') return (cents(text)/100).toFixed(2);
    if (value==='+' || value==='-') {
      if (!text) return '';
      if (/[+-]$/.test(text)) return text.slice(0,-1)+value;
      if (text.endsWith('.')) text=text.slice(0,-1);
    } else if (value==='.') {
      const part = text.split(/[+-]/).at(-1);
      if (part.includes('.')) return text;
      if (!part) text+='0';
    } else if (/^\d$/.test(value)) {
      const part = text.split(/[+-]/).at(-1);
      if (part==='0') text=text.slice(0,-1);
      else if (/\.\d\d$/.test(part)) throw Error('每项最多两位小数。');
      else if (/^\d{8}$/.test(part)) throw Error('每项最多八位整数。');
    } else return text;
    if (text.length>=96) throw Error('请先点等号合计当前金额。');
    return text+value;
  }
  A.cash = { cents, key };
})(window.App);
