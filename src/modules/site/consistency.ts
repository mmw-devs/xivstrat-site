// 站点目录字段与内容包字段的交叉校验：两边各说各话时在构建期直接失败。
export function assertDutyMatchesContent(duty: any, pkg: any) {
  const contentName = pkg.duty.short ?? pkg.duty.name
  if (duty.displayName !== contentName) {
    throw new Error(`站点目录 displayName（${duty.displayName}）与内容包副本短名（${contentName}）不一致：${duty.id}`)
  }
  if (typeof duty.displayName !== 'string' || !duty.displayName.trim()) {
    throw new Error(`站点目录 displayName 不能为空：${duty.id}`)
  }
  if (typeof pkg.duty.name !== 'string' || !pkg.duty.name.trim()) {
    throw new Error(`内容包缺少副本名称：${duty.id}`)
  }
}
