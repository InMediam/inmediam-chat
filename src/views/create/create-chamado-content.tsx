import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@inmediam/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import type { ChamadoDraft } from '../../adapter/chat-adapter'
import { useChatAdapter } from '../../adapter/use-chat-adapter'
import { useChatHttp } from '../../adapter/use-chat-http'
import type { CreateChamadoBody } from '../../api/create-chamado'
import { createChamado } from '../../api/create-chamado'
import { gerarPresignedUrlsParaChamado } from '../../api/gerar-presigned-url'
import type { AnexoRef } from '../../api/send-mensagem'
import { uploadArquivosParaSpaces } from '../../api/upload-arquivos-para-spaces'
import { LoadingSpin } from '../../components/loading-spin'
import { useCategorias } from '../../hooks/use-categorias'
import { useChamadoAnexos } from '../../hooks/use-chamado-anexos'
import { prependChamadoToCache } from '../../hooks/use-chamado-cache'
import { useChamadosChat } from '../../hooks/use-chamados-chat'
import {
  findDestinatarioExterno,
  parseDestinatarioValue,
} from '../../utils/chat-utils'
import { upperCaseFirstLetter } from '../../utils/formatter/text-formatter'
import { getHttpErrorMessage } from '../../utils/get-http-error-message'
import { getUploadErrorMessage } from '../../utils/get-upload-error-message'
import type { ChamadoSchema } from '../../validations/chamado-schema'
import { getChamadoSchema } from '../../validations/chamado-schema'
import { CreateChamadoForm } from './components/create-chamado-form'

export function CreateChamadoContent() {
  const queryClient = useQueryClient()
  const { closeDialog, locacaoId, selectChamado } = useChamadosChat()
  const { capabilities, destinatariosExternos } = useChatAdapter()
  const http = useChatHttp()
  const { data: categorias } = useCategorias()
  const [isUploading, setIsUploading] = useState(false)

  const anexos = useChamadoAnexos({ withPreviewUrls: false })

  const form = useForm<ChamadoSchema>({
    resolver: zodResolver(
      getChamadoSchema({
        requireDestinatario: capabilities.selectDestinatario,
      }),
    ),
    defaultValues: {
      categoria_id: '',
      assunto_id: '',
      locacao_id: locacaoId ? String(locacaoId) : '',
      destinatario: '',
      descricao: '',
    },
  })

  const { control, setValue } = form

  const destinatario = useWatch({ control, name: 'destinatario' })
  const destinatarioExterno = findDestinatarioExterno(
    destinatario,
    destinatariosExternos,
  )

  useEffect(
    function seedLocacaoDaTela() {
      if (locacaoId === undefined) return

      setValue('locacao_id', String(locacaoId))
    },
    [locacaoId, setValue],
  )

  function handleAddAnexos(files: File[]) {
    anexos.addFiles(files)
  }

  function handleRemoveAnexo(index: number) {
    anexos.removeFile(index)
  }

  const { mutateAsync: criarChamado, isPending } = useMutation({
    mutationFn: (body: CreateChamadoBody) => createChamado(http, body),
    onSuccess(response) {
      prependChamadoToCache(queryClient, response.data)
      toast.success('Chamado aberto com sucesso.')
      closeDialog()
      selectChamado(response.data.id)
    },
    onError(error) {
      if (!isAxiosError(error)) {
        toast.error('Erro desconhecido, tente novamente mais tarde')
        return
      }
      toast.error(getHttpErrorMessage(error))
    },
  })

  async function uploadAnexos(files: File[]): Promise<AnexoRef[]> {
    const presignedUrls = await gerarPresignedUrlsParaChamado(
      http,
      files.length,
    )

    await uploadArquivosParaSpaces(
      presignedUrls.map((item, index) => ({
        uploadUrl: item.upload_url,
        file: files[index],
      })),
    )

    return presignedUrls.map((item, index) => ({
      path: item.path,
      mime: files[index].type,
      bytes: files[index].size,
    }))
  }

  function buildChamadoDraft(data: ChamadoSchema): ChamadoDraft {
    const categoria = categorias?.data.find(
      (item) => String(item.id) === data.categoria_id,
    )
    const assunto = categoria?.assuntos.find(
      (item) => String(item.id) === data.assunto_id,
    )

    return {
      categoria: upperCaseFirstLetter({
        text: categoria?.nome ?? '',
        mode: 'only',
      }),
      assunto: upperCaseFirstLetter({
        text: assunto?.descricao ?? '',
        mode: 'only',
      }),
      locacaoId: Number(data.locacao_id),
      descricao: data.descricao,
    }
  }

  async function handleSubmit(data: ChamadoSchema) {
    if (destinatarioExterno) {
      destinatarioExterno.onSubmit(buildChamadoDraft(data))
      closeDialog()
      return
    }

    const files = anexos.previews.map((preview) => preview.file)
    let anexosPayload: AnexoRef[] | undefined

    if (files.length > 0) {
      setIsUploading(true)
      try {
        anexosPayload = await uploadAnexos(files)
      } catch (error) {
        toast.error(
          getUploadErrorMessage(
            error,
            'Erro ao enviar anexos. Tente novamente.',
          ),
        )
        return
      } finally {
        setIsUploading(false)
      }
    }

    // Sem o campo de destinatário o backend resolve a contraparte pela
    // locação, então os dois campos ficam de fora do payload.
    const destinatario = capabilities.selectDestinatario
      ? parseDestinatarioValue(data.destinatario)
      : null

    await criarChamado({
      assunto_id: Number(data.assunto_id),
      locacao_id: Number(data.locacao_id),
      descricao: data.descricao,
      destinatario_tipo: destinatario?.tipo,
      destinatario_id: destinatario?.id,
      anexos: anexosPayload,
    })
  }

  const isSubmitting = isPending || isUploading

  return (
    <form
      className="relative flex w-full min-w-0 flex-col"
      onSubmit={form.handleSubmit(handleSubmit)}
    >
      <FormProvider {...form}>
        <CreateChamadoForm
          destinatarioExterno={destinatarioExterno}
          previews={anexos.previews}
          onAddAnexos={handleAddAnexos}
          onRemoveAnexo={handleRemoveAnexo}
        />
      </FormProvider>

      <div className="relative flex w-full flex-col-reverse gap-3 pt-4 md:flex-row md:gap-5">
        <Button
          className="w-full"
          variant="outline"
          type="button"
          onClick={closeDialog}
        >
          Cancelar
        </Button>
        <Button
          className="w-full"
          type="submit"
          disabled={isSubmitting}
          data-loading-disabled={isSubmitting}
        >
          <LoadingSpin data-pending={isSubmitting} />
          {destinatarioExterno?.submitLabel ?? 'Enviar chamado'}
        </Button>
      </div>
    </form>
  )
}
