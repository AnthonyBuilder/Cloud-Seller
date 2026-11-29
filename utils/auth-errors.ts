// Mensagens conhecidas do servidor (texto em pt-BR) -> chave de tradução.
const SERVER_MESSAGE_KEYS: Record<string, string> = {
  'Sessão de verificação inválida. Entre novamente.': 'auth.server.mfaSessionInvalid',
  'Informe o código de 6 dígitos do aplicativo autenticador.': 'auth.server.mfaCode6',
  'Não foi possível validar o código. Entre novamente.': 'auth.server.mfaValidateRetry',
  'A verificação expirou. Entre novamente com e-mail e senha.': 'auth.server.mfaExpired',
  'Informe sua senha.': 'auth.server.passwordRequired',
  'Sua conta exige verificação em duas etapas, mas ela ainda não foi configurada. Fale com o suporte.': 'auth.server.mfaNotSetup',
  'A conta exige uma etapa adicional de autenticação não disponível.': 'auth.server.extraStep',
  'Informe o código de confirmação de 6 dígitos.': 'auth.server.confirmCode6',
  'A senha deve ter pelo menos 12 caracteres, com letras maiúsculas, minúsculas e números.': 'auth.server.passwordRules',
  'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.': 'auth.server.acceptTerms',
  'Informe o código de redefinição de 6 dígitos.': 'auth.server.resetCode6',
  'Não foi possível gerar o código de configuração.': 'auth.server.mfaSetupFailed',
  'Informe sua senha para desativar.': 'auth.server.disablePasswordRequired',
  'Senha incorreta.': 'auth.server.wrongPassword',
  'Código incorreto. Confira o aplicativo e tente novamente.': 'auth.server.wrongMfaCode',
  'Já existe uma conta usando este e-mail.': 'auth.server.emailExists',
  'Não foi possível enviar o código de confirmação. Tente novamente mais tarde.': 'auth.server.sendCodeFailed',
  'O código informado está incorreto.': 'auth.server.codeWrong',
  'O código expirou. Solicite um novo código.': 'auth.server.codeExpired',
  'Confira o e-mail e os dados informados.': 'auth.server.checkData',
  'Muitas tentativas. Aguarde antes de solicitar outro código.': 'auth.server.tooManyCode',
  'Muitas tentativas. Aguarde antes de tentar novamente.': 'auth.server.tooManyRetry',
  'A conta já pode estar confirmada. Tente entrar ou solicite um novo código.': 'auth.server.maybeConfirmed',
  'O código do aplicativo autenticador está incorreto. Confira e tente novamente.': 'auth.server.totpWrong',
  'A verificação em duas etapas não está habilitada neste serviço. Fale com o suporte.': 'auth.server.mfaUnavailable',
  'É necessário redefinir sua senha antes de entrar.': 'auth.server.resetRequired',
  'Muitas tentativas. Aguarde alguns minutos e tente novamente.': 'auth.server.tooManyMinutes',
  'Confirme seu e-mail antes de entrar.': 'auth.server.confirmEmailFirst',
  'Não foi possível confirmar essa conta. Confira o e-mail ou tente entrar.': 'auth.server.cannotConfirm',
  'Já existe uma conta com este e-mail. Tente entrar.': 'auth.server.emailExistsSignIn',
  'A autenticação está temporariamente indisponível.': 'auth.server.authUnavailable',
  'Informe um e-mail válido.': 'auth.server.validEmail',
  'E-mail ou senha incorretos.': 'auth.server.badCredentials',
  'O Cognito não conseguiu concluir a solicitação. Tente novamente mais tarde.': 'auth.server.cognitoFailed',

}

type Translate = (key: string) => string

export function getAuthError(caught: unknown, fallback: string, t?: Translate) {
  const result = getRawAuthError(caught, fallback)
  const key = t ? SERVER_MESSAGE_KEYS[result.message] : undefined
  return key && t ? { ...result, message: t(key) } : result
}

function getRawAuthError(caught: unknown, fallback: string) {
  if (typeof caught !== 'object' || caught === null) {
    return { message: fallback, code: undefined as string | undefined }
  }

  const error = caught as Record<string, unknown>
  const data = typeof error.data === 'object' && error.data !== null
    ? error.data as Record<string, unknown>
    : undefined
  const details = typeof data?.data === 'object' && data.data !== null
    ? data.data as Record<string, unknown>
    : data

  return {
    message: typeof data?.message === 'string'
      ? data.message
      : typeof data?.statusMessage === 'string'
        ? data.statusMessage
        : typeof error.message === 'string'
          ? error.message
          : typeof error.statusMessage === 'string'
            ? error.statusMessage
            : fallback,
    code: typeof details?.code === 'string' ? details.code : undefined,
  }
}
