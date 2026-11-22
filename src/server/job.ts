import { relogioApp } from '@/server/relogio';
import { db } from '@/server/db';
import { enviarLembretes } from '@/server/disponibilidade';
import { varrer } from '@/server/senhas';

export const INTERVALO_DO_JOB_MS = 30_000;

export function iniciarJob() {
  const rodar = async () => {
    try {
      const r = await varrer({ db, clock: relogioApp });
      if (r.expiradas || r.canceladasNaVirada || r.concluidasNaVirada) {
        console.info(JSON.stringify({ nivel: 'info', evento: 'job.varredura', ...r }));
      }
    } catch (erro) {
      console.error(JSON.stringify({ nivel: 'erro', evento: 'job.varredura', erro: String(erro) }));
    }
  };
  // RF35: o lembrete de disponibilidade roda no mesmo intervalo, com a própria trava diária
  const lembrar = async () => {
    try {
      const r = await enviarLembretes({ db, clock: relogioApp });
      if (r.rodou) console.info(JSON.stringify({ nivel: 'info', evento: 'job.lembrete', ...r }));
    } catch (erro) {
      console.error(JSON.stringify({ nivel: 'erro', evento: 'job.lembrete', erro: String(erro) }));
    }
  };
  setInterval(() => {
    void rodar();
    void lembrar();
  }, INTERVALO_DO_JOB_MS).unref?.();
  void lembrar();
  void rodar();
}
