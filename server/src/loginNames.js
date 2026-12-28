// Many children have no email. They get a login name that looks like one: kabir.mehta@greenfield.local
// Addresses with .local exist nowhere on the internet, so no email is ever sent to them.
import { currentSchool } from './db.js';

export const canReceiveMail = (email) => !email.endsWith('.local');

// `isTaken` tells whether a login name is already used at this school.
export async function makeLoginName(name, isTaken) {
  const start = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'user';
  for (let number = 1; ; number++) {
    const email = `${start}${number === 1 ? '' : number}@${currentSchool()}.local`;
    if (!(await isTaken(email))) return email;
  }
}
