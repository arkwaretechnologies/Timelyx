/**
 * Utility script to generate bcrypt password hashes
 * Usage: node scripts/generate-password-hash.js <password>
 */

const bcrypt = require('bcryptjs')

const password = process.argv[2]

if (!password) {
  console.error('Usage: node scripts/generate-password-hash.js <password>')
  process.exit(1)
}

const hash = bcrypt.hashSync(password, 10)
console.log('\nPassword hash:')
console.log(hash)
console.log('\nYou can use this hash in your SQL insert statement:')
console.log(`INSERT INTO public.users (username, full_name, password_hash, role_id)`)
console.log(`VALUES ('username', 'Full Name', '${hash}', (SELECT id FROM public.roles WHERE name = 'employee'));`)
console.log('')




