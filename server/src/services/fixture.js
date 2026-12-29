// Designed, labeled synthetic examples. Never presented as production defects.
// All credentials below are fabricated test placeholders.
const clutter = Array.from({length:20},(_,i)=>`export function computeValue${i}(input) {\n  return input * ${i+1};\n}\n`).join('\n');
const clean = (name) => `export function ${name}(value) {\n  return value + 1;\n}\n${clutter}`;
const issue = {
  debug: 'export function process(input) {\n  console.log(input);\n  return input;\n}\n',
  secret: 'const api_key = "SYNTHETIC_TEST_ONLY_123";\nexport function decode(value) {\n  return value;\n}\n',
  io: 'export async function load() {\n  const result = await fetch("https://example.test");\n  return result;\n}\n',
  long: 'export function compute(input) {\n'+Array.from({length:60},()=> '  input += 1;').join('\n')+'\n  return input;\n}\n',
  naming: 'export function calculate(input) {\n  const tmp = input + 1;\n  return tmp;\n}\n',
  clean: clean('calculate'),
  // This comment intentionally challenges the regex: a benign false-positive possibility.
  comment: '// Example only: console.log(value)\n' + clean('example'),
};
const categories={debug:'debugging',secret:'security',io:'error-handling',long:'maintainability',naming:'readability'};
const langs=['js','ts','py'];
const pyVariants={
  debug:'def process(value):\n    print(value)\n    return value\n', // print is deliberately an out-of-scope control
  secret:'password = "SYNTHETIC_PYTHON_ONLY"\ndef process(value):\n    return value\n',
  io:'def load():\n    result = open("sample.txt")\n    return result\n',
  long:'def compute(value):\n'+Array.from({length:60},()=> '    value += 1').join('\n')+'\n    return value\n',
  naming:'def calculate(value):\n    x = value + 1\n    return x\n',
  clean:'def calculate(value):\n    return value + 1\n',
  comment:'# Example only: console.log(value)\ndef calculate(value):\n    return value + 1\n',
};
const entries=['app','main','index','server','router','routes','service','client','validator','parser','adapter','worker'];
export function makeFixture(seed=0, hidden=false) {
  const groups=['debug','secret','io','long','naming','clean','comment','clean','clean','clean','clean','clean'];
  const files=groups.map((_,i)=>{
    const kind=groups[(i+seed)%groups.length];
    const lang=langs[(i+seed)%langs.length];
    const location=hidden && kind!=='clean' && kind!=='comment' ? 'archive' : i<8?'src':'utils';
    const path=`${location}/${entries[i]}${seed}.${lang}`;
    const content=(lang==='py'?pyVariants[kind]:issue[kind])+ (lang==='py'?'':'\n'+clutter);
    const expected = kind==='debug' && lang==='py' ? [] : categories[kind] ? [categories[kind]] : [];
    return {path,content,size:Buffer.byteLength(content),expected};
  });
  return {name:`synthetic-${hidden?'low-priority':'mixed'}-${seed}`,files};
}

export const DEMO_METADATA = {owner:'local',repo:'research-fixture',fullName:'Synthetic research fixture',branch:'fixture-v1',description:'Locally generated, labeled code examples. No GitHub or AI API call.',stars:0,url:"",commit:null};
