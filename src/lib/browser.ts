export type InstallPath = 'chrome' | 'firefox' | 'edge' | 'bookmark';

export function installPath(ua: string, touchPoints = 0): InstallPath {
	// iPadOS reports itself as a Mac
	if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'bookmark';
	if (/Firefox\//.test(ua)) return 'firefox';
	if (/Android/.test(ua)) return 'bookmark';
	if (/Edg\//.test(ua)) return 'edge';
	if (/Chrome\//.test(ua)) return 'chrome';
	return 'bookmark';
}

export function inAppBrowser(ua: string): boolean {
	return /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|Line\//.test(ua);
}
