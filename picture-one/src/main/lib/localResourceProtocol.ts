import { net, protocol } from 'electron'
import { pathToFileURL } from 'url'
import { fromFileUrl, localFileProtocol } from './paths'

export function registerLocalResourceProtocol(): void {
  protocol.handle(localFileProtocol, (request) => {
    const filePath = fromFileUrl(request.url)
    return net.fetch(pathToFileURL(filePath).href)
  })
}
