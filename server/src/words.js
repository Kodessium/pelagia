// Names are shown to everybody, so the worst ones are refused. The list is written in ROT13 to keep it out of plain sight.
const rot = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const ANY = rot('avttre avttn snttbg xvxr puvax jrgonpx genaal ergneq encvfg encvat crqbcu crqbsvy puvyqcbea uvgyre fvrturvy juvgrcbjre xxx phag shpx fuvg juber fyhg ovgpu qvyqb cbeab chffl nffubyr zbgureshpx pbpxfhpx zhvr cvmqn pnpng fhtrb fhtvchyn chynzrn shghgv ontchyn phein wrtbf unaqvpncng').split(' ');
const WHOLE = new Set(rot('pbpx qvpx nany nahf encr fcvp qlxr cnxv pbba phz fcrez anmv anmvfg vfvf wvunq snt ubzb chyn chgn shgh shgr phe cbcbane gvtna wvqna obmtbe nqzva nqzvavfgengbe zbqrengbe zbq fgnss flfgrz fhccbeg cryntvn cryntvngrnz freire ahyy haqrsvarq cynlre nabalzbhf').split(' '));
/** Letters only, the way a reader sees them: no accents, no look-alike digits, no spaces. */
export const fold = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s._'-]+/g, '');
const plain = s => fold(s).replace(/[013457@$]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' })[c]).replace(/(.)\1{2,}/g, '$1$1');
export function rude(name) { const p = plain(name), one = p.replace(/(.)\1+/g, '$1'); return WHOLE.has(p) || name.toLowerCase().split(/[\s._'-]+/).some(w => WHOLE.has(plain(w))) || ANY.some(w => p.includes(w) || one.includes(w)); }
