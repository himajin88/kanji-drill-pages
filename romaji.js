'use strict';
// ローマ字からひらがなへの変換。OSのIMEや正解データは使用しない。
const Romaji = (() => {
    const map = Object.create(null);
    const add = (keys, kana) => keys.split(' ').forEach(key => { map[key] = kana; });
    const vowels = 'aiueo';
    for (const [prefix, kana] of Object.entries({
        '':'あいうえお', k:'かきくけこ', s:'さしすせそ', t:'たちつてと', n:'なにぬねの', h:'はひふへほ', m:'まみむめも', r:'らりるれろ', g:'がぎぐげご', z:'ざじずぜぞ', d:'だぢづでど', b:'ばびぶべぼ', p:'ぱぴぷぺぽ'
    })) [...vowels].forEach((v,i) => add(prefix+v,kana[i]));
    for (const [keys,kana] of Object.entries({
        'ya':'や','yu':'ゆ','yo':'よ','wa':'わ','wo':'を','wi':'うぃ','we':'うぇ','shi':'し','chi':'ち','tsu':'つ','fu':'ふ','ji':'じ',
        'shya sya sha':'しゃ','shyu syu shu':'しゅ','shyo syo sho':'しょ','chya cya tya cha':'ちゃ','chyu cyu tyu chu':'ちゅ','chyo cyo tyo cho':'ちょ',
        'jya zya ja':'じゃ','jyu zyu ju':'じゅ','jyo zyo jo':'じょ','she sye':'しぇ','che tye cye':'ちぇ','je jye zye':'じぇ',
        'fa':'ふぁ','fi':'ふぃ','fe':'ふぇ','fo':'ふぉ','fya':'ふゃ','fyu':'ふゅ','fyo':'ふょ','ti':'ち','tu':'つ',
        'thi':'てぃ','dhi':'でぃ','thu':'てゅ','dhu':'でゅ','twu':'とぅ','dwu':'どぅ','tsa':'つぁ','tsi':'つぃ','tse':'つぇ','tso':'つぉ',
        'va':'ゔぁ','vi':'ゔぃ','vu':'ゔ','ve':'ゔぇ','vo':'ゔぉ','kwa':'くぁ','gwa':'ぐぁ','qwa qa':'くぁ','qi':'くぃ','qe':'くぇ','qo':'くぉ','qu':'く',
        'xa la':'ぁ','xi li':'ぃ','xu lu':'ぅ','xe le':'ぇ','xo lo':'ぉ','xya lya':'ゃ','xyu lyu':'ゅ','xyo lyo':'ょ','xtu ltu xtsu ltsu':'っ','xwa lwa':'ゎ','xka lka':'ゕ','xke lke':'ゖ','-':'ー'
    })) add(keys,kana);
    for (const [prefix,kana] of Object.entries({ky:'き',gy:'ぎ',ny:'に',hy:'ひ',by:'び',py:'ぴ',my:'み',ry:'り',dy:'ぢ'})) {
        for (const [v,small] of Object.entries({a:'ゃ',u:'ゅ',o:'ょ'})) add(prefix+v,kana+small);
        add(prefix+'e',kana+'ぇ');
    }
    const keys = Object.keys(map).sort((a,b) => b.length-a.length);
    const prefixes = new Set(keys.flatMap(key => Array.from({length:key.length-1},(_,i) => key.slice(0,i+1))));
    function convert(raw, final=false) {
        let kana='', rest=raw.toLowerCase();
        while (rest) {
            if (rest[0]==='n') {
                if (rest.length===1) return final ? {kana:kana+'ん',pending:'',invalid:false} : {kana,pending:'n',invalid:false};
                if (rest[1]==="'") { kana+='ん'; rest=rest.slice(2); continue; }
                if (rest[1]==='n') {
                    kana+='ん'; rest=rest.slice(/[aiueoy]/.test(rest[2]||'') ? 1 : 2); continue;
                }
                if (!/[aiueoy]/.test(rest[1])) { kana+='ん'; rest=rest.slice(1); continue; }
            }
            if (/^([bcdfghjklmpqrstvwxyz])\1/.test(rest) || rest.startsWith('tc')) {
                kana+='っ'; rest=rest.slice(1); continue;
            }
            const key=keys.find(k => rest.startsWith(k));
            if (key) { kana+=map[key]; rest=rest.slice(key.length); continue; }
            return {kana,pending:rest,invalid:!prefixes.has(rest)};
        }
        return {kana,pending:'',invalid:false};
    }
    return {convert,map:Object.freeze(map)};
})();
if (typeof module !== 'undefined' && module.exports) module.exports=Romaji;
window.initRomaji = () => {
    const form=document.getElementById('quiz-form');
    if (!form) return;
    const fields=[...form.querySelectorAll('.romaji-field')];
    const submit=document.getElementById('quiz-submit');
    const status=document.getElementById('romaji-status');
    const keyboard=document.getElementById('romaji-keyboard');
    const state=fields.map(() => '');
    let active=0;
    function render(i, final=false) {
        const field=fields[i];
        const result=Romaji.convert(state[i],final);
        field.querySelector('.romaji-kana').textContent=result.kana;
        field.querySelector('.romaji-pending').textContent=result.pending;
        field.querySelector('.romaji-placeholder').hidden=!!state[i];
        field.querySelector('input[type=hidden]').value=result.pending ? '' : result.kana;
        field.classList.toggle('romaji-error',result.invalid || (final && !!result.pending));
        return result;
    }
    function focus(i) { active=i; fields[i].querySelector('.romaji-answer').focus(); }
    function say(message) { status.textContent=message; }
    function edit(i,key) {
        if (key==='Backspace') state[i]=state[i].slice(0,-1);
        else if (key==='Delete') state[i]='';
        else if (state[i].length<160) state[i]+=key.toLowerCase();
        const result=render(i);
        say(result.invalid?'変換できないローマ字があります。Backspaceで修正してください。':'');
    }
    function finish(i) {
        const r=render(i,true);
        if (r.pending) { say('第'+(i+1)+'問に未変換のローマ字があります。修正してください。'); return false; }
        say(''); return true;
    }
    function next(i) { if (finish(i)) { if (i+1<fields.length) focus(i+1); else submit.focus(); } }
    fields.forEach((field,i) => {
        const target=field.querySelector('.romaji-answer');
        target.addEventListener('focus', () => { active=i; });
        target.addEventListener('blur', () => finish(i));
        target.addEventListener('keydown', e => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.isComposing || e.key==='Process' || e.key==='Unidentified') { say('キーボードを半角英数（IMEオフ）にしてください。'); return; }
            if (/^[a-zA-Z'-]$/.test(e.key) || ['Backspace','Delete'].includes(e.key)) { e.preventDefault(); edit(i,e.key); }
            else if (e.key==='Enter' || e.key==='ArrowDown') { e.preventDefault(); next(i); }
            else if (e.key==='ArrowUp') { e.preventDefault(); if (i>0 && finish(i)) focus(i-1); }
            else if (e.key===' ') e.preventDefault();
        });
        target.addEventListener('paste', e => e.preventDefault());
        target.addEventListener('drop', e => e.preventDefault());
    });
    keyboard.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
    keyboard.addEventListener('click', e => {
        const button=e.target.closest('button[data-key]'); if (!button) return;
        const key=button.dataset.key;
        if (key==='Enter') { next(active); return; }
        edit(active,key); focus(active);
    });
    form.addEventListener('submit', e => {
        for (let i=0;i<fields.length;i++) { if (!finish(i)) { e.preventDefault(); focus(i); return; } }
    });
    submit.disabled=false;
    keyboard.hidden=false;
    focus(0);
};
