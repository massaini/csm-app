'use client';

import { useId } from 'react';
import { Button } from './button';
import { useDialogoModal } from './dialogo';

/**
 * RF36 — falha ou recusa de uma ação. Só fecha pelo usuário ("Entendi" ou Esc). Por ser um
 * <dialog> nativo, abre por cima de um formulário em modal sem perder o que foi digitado.
 */
export function ModalDeErro({
  mensagem,
  aoFechar,
}: {
  mensagem: string | null | undefined;
  aoFechar: () => void;
}) {
  const aberto = !!mensagem;
  const ref = useDialogoModal(aberto);
  const id = useId();
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-texto`}
      onClose={(e) => {
        e.stopPropagation();
        aoFechar();
      }}
      onKeyDown={(e) => {
        // sem isto, o Chrome pode fechar com um só Esc este modal e o formulário embaixo
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        aoFechar();
      }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-48px)] max-w-[342px] overflow-y-auto rounded-lg border border-border-strong bg-surface p-xl text-left text-text-primary backdrop:bg-black/70"
    >
      {aberto ? (
        <>
          <h2 id={`${id}-titulo`} className="t-title-m">
            Não foi possível concluir
          </h2>
          <p id={`${id}-texto`} className="t-body-m mt-md text-text-secondary">
            {mensagem}
          </p>
          <Button type="button" className="mt-xl" onClick={aoFechar}>
            Entendi
          </Button>
        </>
      ) : null}
    </dialog>
  );
}
