// Formula engine checks for Tiffo Sheets. Run: node tests/sheet_formulas.js [path/to/tiffo.html]
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'tiffo.html'), 'utf8');
const src = html.slice(html.indexOf('const SheetFx = {'), html.indexOf('const Sheets = {'));
const X = new Function(src + '\nreturn SheetFx;')();
let pass=0, fail=0;
const tab = (cells, name='Sheet1') => ({ id: name, name, cells: Object.fromEntries(Object.entries(cells).map(([k,v])=>[k,{v}])) });
function run(cells, f, want, extra=[]) {
  const t = tab({...cells, Z99: f}); const tabs=[t, ...extra]; const b = X.book(tabs);
  const p = X.parseKey('Z99'); let v = b.value(t, p.c, p.r);
  const got = X.isErr(v) ? v.err : v;
  const ok = typeof want === 'number' && typeof got === 'number' ? Math.abs(got-want) < 1e-9 : got === want;
  if (ok) pass++; else { fail++; console.log('FAIL', f, 'want', want, 'got', got, v && v.why || ''); }
}
const D = {A1:'10',A2:'20',A3:'30',A4:'abc',A5:'',B1:'Food',B2:'Rent',B3:'Food',B4:'food',C1:'1,500',C2:'₱2,000.50',C3:'(300)',C4:'12%',D1:'2026-12-03',D2:'Dec 25 2026', E1:"'=not a formula", E2:'TRUE', E3:'09171234567'};
run(D,'=SUM(A1:A5)',60); run(D,'=SUM(A1:A3,5)',65); run(D,'=AVERAGE(A1:A4)',20); run(D,'=MIN(A1:A3)',10); run(D,'=MAX(A1:A3)',30);
run(D,'=COUNT(A1:A5)',3); run(D,'=COUNTA(A1:A5)',4); run(D,'=A1+A2*A3',610); run(D,'=(A1+A2)*A3',900); run(D,'=2^3^2',64);
run(D,'=-A1^2',100); run(D,'=10/4',2.5); run(D,'=A1/0','#DIV/0!'); run(D,'=A1/A5','#DIV/0!'); run(D,'=A4+1','#VALUE!');
run(D,'=IF(A3>25,"High","Normal")','High'); run(D,'=IF(A1>25,"High","Normal")','Normal'); run(D,'=IF(A1>25,"x")',false);
run(D,'=AND(A1>5,A2>5)',true); run(D,'=OR(A1>50,A2>50)',false); run(D,'=NOT(FALSE)',true);
run(D,'=ROUND(2.5)',3); run(D,'=ROUND(-2.5)',-3); run(D,'=ROUND(1.005,2)',1.01); run(D,'=ROUND(1234.5678,-2)',1200); run(D,'=ABS(-7)',7);
run(D,'=0.1+0.2',0.3); run(D,'=SUM(C1:C4)',3200.62); run(D,'=C4*100',12);
run(D,'=SUMIF(B1:B4,"Food",A1:A4)',40); run(D,'=COUNTIF(B1:B4,"food")',3); run(D,'=SUMIF(A1:A3,">15")',50); run(D,'=COUNTIF(A1:A5,"<>10")',4);
run(D,'=COUNTIF(B1:B4,"F*")',3); run(D,'=SUMIFS(A1:A4,B1:B4,"Food",A1:A4,">5")',40); run(D,'=COUNTIFS(B1:B4,"Food",A1:A4,">15")',1);
run(D,'=AVERAGEIF(B1:B3,"Food",A1:A3)',20);
run(D,'=IFERROR(1/0,"none")','none'); run(D,'=IFERROR(5,"none")',5);
run(D,'=YEAR(D1)',2026); run(D,'=MONTH(D2)',12); run(D,'=DAY(D2)',25); run(D,'=D2-D1',22); run(D,'=DATE(2026,12,3)=D1',true); run(D,'=DATE(2026,13,1)',X.toSerial(2027,1,1));
run(D,'=CONCAT("a",B1,1)','aFood1'); run(D,'="x"&A1','x10'); run(D,'=LEFT("Tiffo",2)','Ti'); run(D,'=RIGHT("Tiffo",3)','ffo'); run(D,'=MID("Tiffo",2,3)','iff'); run(D,'=LEN(B2)',4);
run(D,'=UPPER(B2)','RENT'); run(D,'=TRIM("  a   b ")','a b');
run(D,'=E1','=not a formula'); run(D,'=E2',true); run(D,'=E3','09171234567');
run(D,'=FOO(1)','#NAME?'); run(D,'=hello','#NAME?'); run(D,'=SUM(A1:A3','#ERROR!'); run(D,'=1+','#ERROR!'); run(D,'=A1:A3','#VALUE!');
run(D,'=SUM(B:B)',0); run(D,'=SUM(A:A)',60);
run({A1:'=A2',A2:'=A1'},'=A1','#CYCLE!'); run({},'=Z99','#CYCLE!');
run(D,'=Sheet2!A1*2',14,[tab({A1:'7'},'Sheet2')]); run(D,"='My tab'!A1",3,[tab({A1:'3'},'My tab')]); run(D,'=Nope!A1','#REF!');
run(D,'=#REF!+1','#REF!'); run(D,'=1=1',true); run(D,'="a"<"B"',true); run(D,'=5%',0.05); run(D,'=SUM(1;2)',3);
run(D,'=TODAY()>D1-1000',true); run(D,'=MEDIAN(A1:A3,40)',25); run(D,'=PRODUCT(A1:A2)',200); run(D,'=ROUNDUP(1.21,1)',1.3); run(D,'=ROUNDDOWN(-1.29,1)',-1.2);

// Stage 5 functions
const L = {A1:'Rice',B1:'50',C1:'kg',A2:'Eggs',B2:'8',C2:'pc',A3:'Milk',B3:'95',C3:'L',E1:'0',E2:'1000',E3:'5000',F1:'3%',F2:'5%',F3:'8%'};
run(L,'=VLOOKUP("eggs",A1:C3,2,FALSE)',8); run(L,'=VLOOKUP("Tea",A1:C3,2,FALSE)','#N/A'); run(L,'=VLOOKUP(2500,E1:F3,2,TRUE)',0.05); run(L,'=VLOOKUP("Rice",A1:C3,4,FALSE)','#REF!');
run(L,'=XLOOKUP("Milk",A1:A3,B1:B3)',95); run(L,'=XLOOKUP("Tea",A1:A3,B1:B3,"none")','none'); run(L,'=MATCH("Milk",A1:A3,0)',3); run(L,'=INDEX(A1:C3,2,3)','pc'); run(L,'=INDEX(B1:B3,MATCH("Milk",A1:A3,0))',95);
run(L,'=SUMPRODUCT(B1:B3,B1:B3)',50*50+64+95*95); run(L,'=MAXIFS(B1:B3,C1:C3,"<>kg")',95); run(L,'=MINIFS(B1:B3,C1:C3,"<>kg")',8); run(L,'=AVERAGEIFS(B1:B3,C1:C3,"<>kg")',51.5);
run(L,'=MOD(-7,3)',2); run(L,'=INT(-2.5)',-3); run(L,'=SQRT(16)',4); run(L,'=SQRT(-1)','#NUM!'); run(L,'=VALUE("1,234.5")',1234.5); run(L,'=ISBLANK(Z1)',true); run(L,'=ISNUMBER(B1)',true); run(L,'=ISTEXT(A1)',true); run(L,'=ISERROR(1/0)',true);
run(L,'=WEEKDAY(DATE(2026,12,3))',5); run(L,'=WEEKDAY(DATE(2026,12,3),2)',4); run(L,'=DAYS(DATE(2026,12,25),DATE(2026,12,3))',22);
run(L,'=EDATE(DATE(2026,1,31),1)=DATE(2026,2,28)',true); run(L,'=EOMONTH(DATE(2026,2,10),0)=DATE(2026,2,28)',true); run(L,'=EDATE(DATE(2026,3,15),-3)=DATE(2025,12,15)',true);
run(L,'=ROUND(PMT(0.01,12,-10000),2)',888.49); run(L,'=PMT(0,10,-1000)',100); run(L,'=ROUND(FV(0.005,12,-1000),2)',12335.56); run(L,'=ROUND(NPER(0.01,-888.49,10000),2)',12);
// remap
const eq=(a,b,m)=>{ if(a===b) pass++; else {fail++; console.log('FAIL',m,'got',a,'want',b);} };
eq(X.offset('=A1+$B$2+B$3+$C4', 1, 2), '=B3+$B$2+C$3+$C6', 'offset');
eq(X.offset('=SUM(A1:A3)&"A1"', 0, 1), '=SUM(A2:A4)&"A1"', 'offset range keeps strings');
eq(X.offset('=A1', -1, 0), '=#REF!', 'offset off-grid');
eq(X.shift('=SUM(A1:A10)+A5', {axis:'r', at:4, n:2, tabName:'S', sameTab:true}), '=SUM(A1:A12)+A7', 'insert rows');
eq(X.shift('=SUM(A1:A10)+A5', {axis:'r', at:4, n:-1, tabName:'S', sameTab:true}), '=SUM(A1:A9)+#REF!', 'delete row');
eq(X.shift('=SUM(A5:A10)', {axis:'r', at:4, n:-1, tabName:'S', sameTab:true}), '=SUM(A5:A9)', 'delete range start');
eq(X.shift('=SUM(A1:A5)', {axis:'r', at:4, n:-1, tabName:'S', sameTab:true}), '=SUM(A1:A4)', 'delete range end');
eq(X.shift('=B1+S!B1+T!B1', {axis:'c', at:0, n:1, tabName:'S', sameTab:false}), '=B1+S!C1+T!B1', 'other tab refs');
eq(X.shift('=LOG10(1)+A1', {axis:'r', at:0, n:1, tabName:'S', sameTab:true}), '=LOG10(1)+A2', 'function names untouched');
// literals and display
eq(X.literal('₱1,500').n, 'currency', 'currency hint'); eq(X.literal('12%').v, 0.12, 'pct'); eq(X.literal('2026-02-30').v, '2026-02-30', 'bad date stays text');
eq(X.display(1234.5,{n:'number'}), '1,234.50', 'number fmt'); eq(X.display(-50,{n:'accounting'}, (v,d)=>'₱'+v.toFixed(d)), '(₱50.00)', 'accounting');
eq(X.display(0.125,{n:'percent',d:1}), '12.5%', 'percent'); eq(X.display(X.toSerial(2026,12,3),{n:'date'}), 'Dec 3, 2026', 'date'); eq(X.display(14.5/24,{n:'time'}), '2:30 PM', 'time');
eq(X.display(0.1+0.2), '0.3', 'general float');
const c = X.csvParse('a,b\n"x, y","he said ""hi"""\n1,2'); eq(JSON.stringify(c.rows), JSON.stringify([['a','b'],['x, y','he said "hi"'],['1','2']]), 'csv parse');
eq(X.csvParse('a;b;c\n1;2;3').delim, ';', 'csv delim'); eq(X.csvCell('=cmd()'), "'=cmd()", 'csv injection'); eq(X.csvCell('-5'), '-5', 'csv negative');
// big range perf
const big = {}; for (let r=1;r<=5000;r++){ big['A'+r]=String(r); big['B'+r]='=A'+r+'*2'; }
const t0=Date.now(); run(big,'=SUM(B1:B5000)',25005000); if (Date.now() - t0 > 2000) { fail++; console.log('FAIL slow 5000-row sum'); } else pass++;
console.log(pass + '/' + (pass + fail) + ' formula checks passed'); process.exit(fail ? 1 : 0);
