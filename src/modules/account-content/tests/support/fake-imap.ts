import net from 'node:net'
import type { AddressInfo } from 'node:net'
import type { MailServer } from '../../mail/imap-source'

export interface FakeMail { from: string; subject: string; arrived: Date; type?: 'plain' | 'html'; body: string; box?: string; to?: string; deliveredTo?: string }

const imapDate = (d: Date) => {
  const month = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  return `${String(d.getUTCDate()).padStart(2, ' ')}-${month}-${d.getUTCFullYear()} ${d.toISOString().slice(11, 19)} +0000`
}

/** Yalnızca okuyucunun kullandığı komutları bilen, düz bağlantılı IMAP sunucusu. */
export class FakeImap {
  mails: FakeMail[] = []
  password = 'dogru'
  readonly commands: string[] = []
  private readonly sockets = new Set<net.Socket>()
  private readonly server = net.createServer(socket => this.serve(socket))

  async start(): Promise<this> {
    await new Promise<void>(resolve => this.server.listen(0, '127.0.0.1', resolve))
    return this
  }
  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy()
    await new Promise(resolve => this.server.close(resolve))
  }
  get address(): MailServer { return { host: '127.0.0.1', port: (this.server.address() as AddressInfo).port, secure: false } }

  private serve(socket: net.Socket): void {
    this.sockets.add(socket)
    socket.on('close', () => this.sockets.delete(socket)).on('error', () => undefined)
    let box = 'INBOX'
    let pending = ''
    const send = (...lines: string[]) => socket.write(lines.map(l => `${l}\r\n`).join(''))
    const inBox = () => this.mails.map((mail, i) => ({ mail, uid: i + 1 })).filter(({ mail }) => (mail.box ?? 'INBOX') === box)
    send('* OK [CAPABILITY IMAP4rev1 UIDPLUS] hazir')
    socket.setEncoding('utf8').on('data', (chunk: string) => {
      pending += chunk
      for (let end = pending.indexOf('\r\n'); end >= 0; end = pending.indexOf('\r\n')) {
        const line = pending.slice(0, end)
        pending = pending.slice(end + 2)
        const [, tag, command] = /^(\S+) (.*)$/.exec(line) ?? []
        if (!command) continue
        this.commands.push(command.replace(/^LOGIN .*/, 'LOGIN'))
        const ok = () => send(`${tag} OK tamam`)
        if (/^CAPABILITY/.test(command)) { send('* CAPABILITY IMAP4rev1 UIDPLUS'); ok() }
        else if (/^LOGIN/.test(command)) { if (command.endsWith(`"${this.password}"`) || command.endsWith(` ${this.password}`)) ok(); else send(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`) }
        else if (/^(LIST|LSUB)/.test(command)) { if (!/""$/.test(command)) send('* LIST (\\HasNoChildren) "/" INBOX', '* LIST (\\HasNoChildren \\Junk) "/" Spam'); else send('* LIST (\\Noselect) "/" ""'); ok() }
        else if (/^(EXAMINE|SELECT)/.test(command)) {
          box = /Spam/.test(command) ? 'Spam' : 'INBOX'
          send(`* ${inBox().length} EXISTS`, '* 0 RECENT', '* FLAGS (\\Seen)', '* OK [UIDVALIDITY 1] tamam', `* OK [UIDNEXT ${this.mails.length + 1}] tamam`, `${tag} OK [READ-ONLY] tamam`)
        }
        else if (/^UID SEARCH/.test(command)) { send(`* SEARCH ${inBox().map(m => m.uid).join(' ')}`.trimEnd()); ok() }
        else if (/^UID FETCH/.test(command)) {
          const wanted = new Set(/^UID FETCH (\S+)/.exec(command)![1].split(',').flatMap(r => { const [a, b = a] = r.split(':').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i) }))
          inBox().forEach(({ mail, uid }, i) => {
            if (!wanted.has(uid)) return
            const body = Buffer.from(mail.body, 'utf8').toString('base64')
            const size = Buffer.byteLength(body)
            if (/BODY(?:\.PEEK)?\[/.test(command) && !/ENVELOPE/.test(command)) {
              const mime = `Content-Type: text/${mail.type ?? 'plain'}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n`
              const parts = [...command.matchAll(/BODY(?:\.PEEK)?\[([^\]]*)\](?:<(\d+)\.\d+>)?/g)].map(([, name, from]) => {
                const value = /MIME|HEADER/.test(name) ? mime : from === undefined ? body : body.slice(Number(from))
                return `BODY[${name}]${from === undefined ? '' : `<${from}>`} {${Buffer.byteLength(value)}}\r\n${value}`
              })
              socket.write(`* ${i + 1} FETCH (UID ${uid} RFC822.SIZE ${size} ${parts.join(' ')})\r\n`)
              return
            }
            const [name, host] = mail.from.split('@')
            const address = `((NIL NIL "${name}" "${host}"))`
            const [toName, toHost] = (mail.to ?? 'a@ornek.test').split('@')
            const asked = /BODY\.PEEK\[(HEADER\.FIELDS \([^)]*\))\]/.exec(command)?.[1]
            const headers = `${mail.deliveredTo ? `Delivered-To: ${mail.deliveredTo}\r\n` : ''}\r\n`
            send(`* ${i + 1} FETCH (UID ${uid} INTERNALDATE "${imapDate(mail.arrived)}" ENVELOPE ("${mail.arrived.toUTCString()}" "${mail.subject}" ${address} ${address} ${address} ((NIL NIL "${toName}" "${toHost}")) NIL NIL NIL "<${uid}@test>")${asked ? ` BODY[${asked}] {${headers.length}}\r\n${headers}` : ''} BODYSTRUCTURE ("TEXT" "${(mail.type ?? 'plain').toUpperCase()}" ("CHARSET" "utf-8") NIL NIL "BASE64" ${size} 1 NIL NIL NIL))`)
          })
          ok()
        }
        else if (/^LOGOUT/.test(command)) { send('* BYE'); ok(); socket.end() }
        else ok()
      }
    })
  }
}
