/**
 * 交互模块注册表（浏览器与 Node 均可运行）。
 *
 * 每个模块声明 id、scope（site 或 content）、可选 triggers 与 create(context)。
 * site 模块由站点直接挂载；content 模块挂载点由站点自动识别内容结构后生成，
 * 不写在内容包 JSON 里，具体见 docs/interaction-contract.md。
 */

const MODULE_ID_RE = /^[a-z][a-z0-9-]*$/u
const SCOPES = new Set(['site', 'content'])
const POSITIONS = new Set(['before', 'after', 'prepend', 'append', 'replace'])

export class InteractionRegistryError extends Error {
  constructor(message) {
    super(message)
    this.name = 'InteractionRegistryError'
  }
}

function validateModule(module) {
  if (!module || typeof module !== 'object') throw new InteractionRegistryError('交互模块必须是对象')
  if (typeof module.id !== 'string' || !MODULE_ID_RE.test(module.id)) {
    throw new InteractionRegistryError(`交互模块 id 非法：${String(module.id)}`)
  }
  if (!SCOPES.has(module.scope)) {
    throw new InteractionRegistryError(`交互模块 ${module.id} 的 scope 必须是 site 或 content`)
  }
  if (typeof module.create !== 'function') {
    throw new InteractionRegistryError(`交互模块 ${module.id} 缺少 create 函数`)
  }
  if (module.triggers !== undefined && !Array.isArray(module.triggers)) {
    throw new InteractionRegistryError(`交互模块 ${module.id} 的 triggers 必须是数组`)
  }
}

export function createInteractionRegistry() {
  const modules = new Map()

  function register(module) {
    validateModule(module)
    if (modules.has(module.id)) {
      throw new InteractionRegistryError(`交互模块重复注册：${module.id}`)
    }
    modules.set(module.id, module)
    return module
  }

  function get(id) {
    return modules.get(id)
  }

  function list() {
    return [...modules.keys()]
  }

  function mount(id, context = {}) {
    const module = modules.get(id)
    if (!module) throw new InteractionRegistryError(`未注册的交互模块：${id}`)
    const instance = module.create({ ...context, module })
    if (instance?.destroy !== undefined && typeof instance.destroy !== 'function') {
      throw new InteractionRegistryError(`交互模块 ${id} 的 destroy 必须是函数`)
    }
    return {
      id,
      destroy: () => instance?.destroy?.(),
    }
  }

  /**
   * 按挂载声明挂载 content 模块。
   * 声明：{ module, target, position, config }
   * target 为当前页面某节点的结构 ID（节点元素带 id）。
   */
  function mountDeclared(declarations, context = {}) {
    if (!Array.isArray(declarations)) {
      throw new InteractionRegistryError('挂载声明必须是数组')
    }
    const doc = context.document
    if (!doc) throw new InteractionRegistryError('挂载声明需要提供 document')
    const mounted = []

    function cleanup(entry) {
      try {
        entry.instance.destroy()
      } finally {
        entry.host.remove()
        if (entry.replaceTarget) {
          if (entry.targetElement && entry.parentNode) {
            entry.parentNode.insertBefore(entry.targetElement, entry.nextSibling && entry.nextSibling.parentNode === entry.parentNode ? entry.nextSibling : null)
          }
        }
      }
    }

    try {
      for (const declaration of declarations) {
        if (!declaration || typeof declaration !== 'object') {
          throw new InteractionRegistryError('挂载声明必须是对象')
        }
        const { module: moduleId, target, position = 'after', config = {} } = declaration
        const module = modules.get(moduleId)
        if (!module) throw new InteractionRegistryError(`未注册的交互模块：${String(moduleId)}`)
        if (module.scope !== 'content') {
          throw new InteractionRegistryError(`交互模块 ${moduleId} 不是 content 模块`)
        }
        if (!POSITIONS.has(position)) {
          throw new InteractionRegistryError(`交互模块 ${moduleId} 的挂载位置非法：${String(position)}`)
        }
        if (typeof target !== 'string' || !target) {
          throw new InteractionRegistryError(`交互模块 ${moduleId} 缺少挂载目标节点`)
        }
        const targetElement = doc.getElementById(target)
        if (!targetElement) {
          throw new InteractionRegistryError(`交互模块 ${moduleId} 的挂载目标不存在：${target}`)
        }
        const host = doc.createElement('div')
        host.className = 'interaction-host'
        host.dataset.interactionModule = moduleId
        host.dataset.interactionTarget = target
        const parentNode = targetElement.parentNode
        const nextSibling = targetElement.nextSibling
        if (position === 'before') parentNode?.insertBefore(host, targetElement)
        else if (position === 'after') parentNode?.insertBefore(host, targetElement.nextSibling)
        else if (position === 'prepend') targetElement.insertBefore(host, targetElement.firstChild)
        else if (position === 'append') targetElement.appendChild(host)
        else if (position === 'replace') parentNode?.insertBefore(host, targetElement)
        try {
          const instance = mount(moduleId, {
            ...context,
            host,
            target: targetElement,
            targetId: target,
            position,
            config,
          })
          if (position === 'replace') targetElement.remove()
          mounted.push({
            instance,
            host,
            replaceTarget: position === 'replace',
            targetElement,
            parentNode,
            nextSibling,
          })
        } catch (error) {
          host.remove()
          throw error
        }
      }
    } catch (error) {
      for (const entry of mounted.reverse()) cleanup(entry)
      throw error
    }
    return {
      destroy: () => {
        for (const entry of mounted.reverse()) cleanup(entry)
      },
    }
  }

  return { register, get, list, mount, mountDeclared }
}
