const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
process.chdir(require('node:path').join(__dirname, '..'))

const shots = {Preview:'preview', Equalizer:'eq', Monitor:'monitor', Comparison:'compare', Memory:'memory',SignalPath:'route',Mini:'mini',Match:'match'}
const manifest = 'scripts/screenshots.sha256'
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim()
const check = process.argv.includes('--check')
const images = Object.keys(shots).map(name => name + '.png')
const paths = [...git('ls-files', '-z', '--cached', ...(check ? [] : ['--others','--exclude-standard']), '--', 'web').split('\0').filter(Boolean), ...images].sort()
function digest(){
  const hash = createHash('sha256')
  for(const path of paths) hash.update(path+'\0'+git(check ? 'rev-parse' : 'hash-object', check ? ':'+path : path)+'\n')
  return hash.digest('hex')
}
if(check){
  if (git('show', ':'+manifest) !== digest()){
    console.error('Refresh with node scripts/screenshots.cjs and stage the screenshots and manifest.')
    process.exit(1)
  }
} else {
  fs.mkdirSync('.build', {recursive:true})
  for (const suite of ['listen','routes','eq','ui']) execFileSync(process.execPath, ['tests/'+suite+'.cjs'], {stdio:'inherit'})
  for (const [name, file] of Object.entries(shots)) fs.copyFileSync('.build/'+file+'.png', name+'.png')
  fs.writeFileSync(manifest, digest()+'\n')
}
