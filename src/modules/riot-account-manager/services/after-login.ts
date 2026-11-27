import type { AccountRecord, OperationRecord } from '../domain/types'
import type { Logger } from '../infra/logger'
import type { RiotWebDriver } from '../riot/RiotWebDriver'

/*
 * ═══════════════════════════════════════════════════════════════════════════════════
 *  REFERANS NOKTASI · RIOT GİRİŞİ SONRASI                    @ref:riot-after-login
 * ═══════════════════════════════════════════════════════════════════════════════════
 *
 *  SİSTEM BURAYA KADAR KENDİSİ GETİRİR
 *    1. İşlem açılır (PENDING) ve resmi Riot penceresi açılır → AUTHENTICATION_REQUIRED
 *       ("Giriş gerekli" adımı).
 *    2. Operatör açılan pencerede kendisi giriş yapar (gerekirse 2FA / e-posta kodu).
 *    3. "Oturumu kontrol et" ya da "Otomatik ilerle" yoklaması oturumu AUTHENTICATED bulur.
 *    4. Doğrulama kaydedilir: `operation.sessionVerifiedAt` dolu, olay geçmişine
 *       "Riot oturumu doğrulandı." yazılmıştır.
 *    → `afterLogin` TAM BU ANDA çağrılır (orchestrator.ts › checkSession).
 *
 *  NE ZAMAN, KAÇ KEZ
 *    - Giriş başına bir kez: oturum ilk kez doğrulandığında ya da oturum düşüp yeniden
 *      giriş yapıldığında. Sonraki her 10 sn'lik yoklamada TEKRAR ÇAĞRILMAZ.
 *    - Hesap kilidi altında çalışır: kodun bitene kadar bu hesapta başka adım
 *      (e-posta üretme, form doldurma…) başlamaz; çakışma olmaz.
 *    - Süre sınırı: AFTER_LOGIN_HOOK_TIMEOUT_MS (config/constants.ts). Süre dolunca
 *      `context.signal` iptal edilir ve sistem devam eder. Uzun işlerde sinyali dinle.
 *
 *  SİSTEMİ BOZMAMA GARANTİSİ
 *    - Fonksiyon boş kalırsa sistem bugünkü gibi çalışır.
 *    - Kodun hata fırlatırsa ya da süreyi aşarsa hata loglanır ("after-login hook
 *      failed"), giriş doğrulaması geçerli kalır ve varsayılan akış sürer.
 *    - `context.operation` / `context.account` salt okunur kopyalardır. İşlem durumunu
 *      buradan değiştirmeye çalışma: durum geçişleri yalnızca orchestrator üzerinden
 *      (state-machine.ts kurallarıyla) yapılır.
 *
 *  BURADAN SONRA SİSTEMİN VARSAYILAN AKIŞI (sen değiştirmezsen aynen sürer)
 *    generate-email / set-email → generate-password → approve → auto-email-change
 *    → confirm-email-change → auto-password-change → final-verify → COMPLETED
 *    Hangi adımın otomatik başlayacağına istemci karar verir:
 *      ui/view-model.ts › nextAutoStep  (@ref:riot-after-login işaretli dal)
 *    Hangi düğmelerin sunulacağına sunucu karar verir:
 *      domain/state-machine.ts › allowedActions  (@ref:riot-after-login işaretli dal)
 *
 *  KULLANABİLECEKLERİN
 *    - `context.driver`: girişli Riot penceresini süren tarayıcı. Anahtar `account.id`.
 *        driver.requestEmailChange(account.id, yeniEposta, { signal })
 *        driver.enterVerificationCode(account.id, kod, { signal })
 *        driver.changePassword(account.id, mevcutSifre, yeniSifre, { signal })
 *      Sonuçlar: 'submitted' | 'code_required' | 'rejected' | 'form_not_found' | 'login_required'
 *    - `context.logger`: alanlar loga yazılmadan önce maskelenir; yine de şifre/e-posta
 *      gibi gizli değerleri loglama.
 *    - Şifreli alanlar (currentPasswordEnc, newEmailEnc…) burada çözülmez. Çözme örneği
 *      için orchestrator.ts › autoPasswordChange'e bak (credentialAad + cipher.decrypt).
 */

export interface AfterLoginContext {
  /** Giriş doğrulandıktan hemen sonraki işlem kaydı (salt okunur kopya). */
  readonly operation: Readonly<OperationRecord>
  readonly account: Readonly<AccountRecord>
  /**
   * true → işlem girişten önce daha ileri bir adımdaydı (oturum düşmüştü) ve kaldığı adımdan
   * devam ediyor; `operation.status` o adımı gösterir. false → ilk giriş, sıradaki adım e-posta.
   */
  readonly resumed: boolean
  readonly driver: RiotWebDriver
  readonly logger: Logger
  /** Süre dolduğunda ya da sunucu kapanırken iptal edilir. */
  readonly signal: AbortSignal
}

export type AfterLoginHook = (context: AfterLoginContext) => Promise<void>

export const afterLogin: AfterLoginHook = async context => {
  // ▼▼▼ ──────────── KENDİ KODUNU BURAYA EKLE  (@ref:riot-after-login) ──────────── ▼▼▼

  void context

  // ▲▲▲ ─────────────────────────────────────────────────────────────────────────── ▲▲▲
}
