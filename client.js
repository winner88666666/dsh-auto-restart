window.__ModuleLoader__.load({
  id: 'dsh-auto-restart',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const en = {
      restart: 'Restart',
      restarting: 'Restarting…',
      scheduled: 'Restart scheduled',
      failed: 'Restart failed',
      tip: 'Restart DeepSeek Harness (takes a few seconds)',
      errorPrefix: 'Error: ',
      confirmTitle: 'Restart DeepSeek Harness?',
      confirmBody: 'All current sessions will be closed and the app will reopen in a few seconds. Make sure your work is saved.',
      confirm: 'Restart now',
      cancel: 'Cancel',
    }
    const zh = {
      restart: '重启',
      restarting: '重启中…',
      scheduled: '已安排重启',
      failed: '重启失败',
      tip: '重启 DeepSeek Harness（需几秒）',
      errorPrefix: '错误：',
      confirmTitle: '确认重启 DeepSeek Harness？',
      confirmBody: '所有当前会话将被关闭，应用会在几秒后重新打开。请确保工作已保存。',
      confirm: '立即重启',
      cancel: '取消',
    }

    function RestartIcon() {
      // 内联 SVG：粗圆形箭头（开口朝下，箭头在右下），避免 data URI / 图片缓存问题
      return h('svg', {
        width: '14', height: '14',
        viewBox: '0 0 100 100',
        fill: 'none',
        'aria-hidden': 'true',
        style: { display: 'block', width: '14px', height: '14px', position: 'relative', left: '-7px' },
      },
        h('path', {
          d: 'M 21 65 A 34 34 0 1 1 79 65',
          stroke: 'currentColor',
          strokeWidth: '12',
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M 65 62 L 93 62 L 79 82 Z',
          fill: 'currentColor',
          stroke: 'currentColor',
          strokeWidth: '4',
          strokeLinejoin: 'round',
        }),
      )
    }

    function RestartButton({ t }) {
      const [confirming, setConfirming] = React.useState(false)
      const [state, setState] = React.useState('idle')
      const [detail, setDetail] = React.useState('')
      const [hover, setHover] = React.useState(false)

      const doRestart = async () => {
        setConfirming(false)
        if (state !== 'idle') return
        setState('pending')
        try {
          const response = await fetch('/api/auto-restart', { method: 'POST' })
          const result = await response.json()
          if (result && result.ok) {
            setState('done')
          } else {
            setState('error')
            setDetail((result && result.error) ? (t('errorPrefix') + result.error) : t('failed'))
          }
        } catch (error) {
          setState('error')
          setDetail(t('errorPrefix') + String(error && error.message ? error.message : error))
        }
      }

      return h('div', {
        style: {
          position: 'absolute',
          top: 0,
          right: '126px',
          width: '44px',
          height: 'var(--dsh-windows-titlebar-height, 59px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
        },
      },
        h('button', {
          type: 'button',
          title: detail || t('tip'),
          'aria-label': t('restart'),
          onClick: () => { if (state === 'idle') setConfirming(true) },
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          disabled: state !== 'idle',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            padding: 0,
            border: 'none',
            background: hover ? 'rgba(128,128,128,0.18)' : 'transparent',
            color: '#333333',
            cursor: state === 'idle' ? 'pointer' : 'default',
            opacity: state === 'pending' ? 0.5 : 1,
            WebkitAppRegion: 'no-drag',
          },
        }, h(RestartIcon)),
        confirming && h('div', {
          role: 'presentation',
          onClick: () => setConfirming(false),
          style: {
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.45)',
            pointerEvents: 'auto',
          },
        }, h('div', {
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('confirmTitle'),
          onClick: e => e.stopPropagation(),
          style: {
            minWidth: '320px',
            maxWidth: '440px',
            padding: '20px',
            borderRadius: '12px',
            background: 'var(--dsw-alias-bg-base, var(--dsh-bg, #fff))',
            color: 'inherit',
            boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
            border: '1px solid var(--dsh-border, rgba(128,128,128,0.35))',
          },
        },
          h('div', { style: { fontSize: '15px', fontWeight: 600, marginBottom: '10px' } }, t('confirmTitle')),
          h('div', { style: { fontSize: '13px', lineHeight: 1.6, opacity: 0.85, marginBottom: '20px' } }, t('confirmBody')),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '10px' } },
            h('button', {
              type: 'button',
              onClick: () => setConfirming(false),
              style: {
                padding: '6px 14px', borderRadius: '6px', cursor: 'pointer',
                border: '1px solid var(--dsh-border, rgba(128,128,128,0.35))',
                background: 'transparent', color: 'inherit', fontSize: '13px',
              },
            }, t('cancel')),
            h('button', {
              type: 'button',
              onClick: doRestart,
              style: {
                padding: '6px 14px', borderRadius: '6px', cursor: 'pointer',
                border: '1px solid transparent',
                background: 'var(--dsh-primary, #4c6ef5)', color: '#fff', fontSize: '13px',
              },
            }, t('confirm')),
          ),
        )),
        (state === 'pending' || state === 'done') && h('div', {
          role: 'presentation',
          style: {
            position: 'fixed',
            inset: 0,
            zIndex: 10001,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.55)',
            pointerEvents: 'auto',
            cursor: 'wait',
          },
        }, h('div', {
          style: {
            padding: '18px 28px',
            borderRadius: '10px',
            background: 'var(--dsw-alias-bg-base, var(--dsh-bg, #fff))',
            color: 'inherit',
            fontSize: '15px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.3)',
          },
        }, t('restarting'))),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('auto-restart', { en, zh }), 'auto-restart: locale')
        const t = ctx.locale.bind('auto-restart')
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'auto-restart-top',
          order: 10,
          inject: () => ({ t }),
        }, RestartButton))
      },
    }
  },
})
