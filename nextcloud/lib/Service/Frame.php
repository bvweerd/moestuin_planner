<?php

declare(strict_types=1);

namespace OCA\Moestuin\Service;

use OCA\Moestuin\AppInfo\Application;
use OCP\App\IAppManager;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\EmptyContentSecurityPolicy;
use OCP\AppFramework\Http\FeaturePolicy;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\L10N\IFactory;

/** The app itself: app/index.html, with what it has to know of this server and the policy that says what it may load. */
class Frame {
	/** Share links hold the whole plan after the #, so they open on the public site, without an account here. */
	private const SHARE = 'https://bvweerd.github.io/moestuin_planner/app/';

	public function __construct(
		private IAppManager $apps,
		private IURLGenerator $urls,
		private IFactory $languages,
	) {
	}

	/** @param array<string, string> $more for ui/host.js, besides what is always there */
	public function page(IUser $user, array $more = []): DataDisplayResponse {
		$host = $more + [
			'uid' => $user->getUID(),
			'dav' => $this->urls->getWebroot() . '/remote.php/dav',
			'texts' => $this->urls->linkToRoute('moestuin.page.texts', ['code' => 'xx']),
			'jobs' => $this->urls->linkToRoute('moestuin.jobs.read', ['file' => 0]),
			'files' => $this->urls->linkToRoute('files.view.index'),
			'show' => $this->urls->getWebroot() . '/index.php/f/',
			'share' => self::SHARE,
			'lang' => $this->languages->getUserLanguage($user),
		];
		$html = (string)file_get_contents($this->folder() . '/index.html');
		$attribute = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
		$base = $this->apps->getAppWebPath(Application::APP_ID) . '/web/' . $this->version() . '/';
		$html = str_replace('{base}', $attribute($base), $html);
		$html = str_replace('<head>', '<head><meta name="nextcloud" content="' . $attribute(json_encode($host, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)) . '">', $html);
		$response = new DataDisplayResponse($html, 200, ['Content-Type' => 'text/html; charset=utf-8']);
		// Scripts only from this server, and the import map by its hash; other hosts only for the forecast.
		$csp = new EmptyContentSecurityPolicy();
		$csp->addAllowedScriptDomain("'self'");
		if (preg_match('/<script type="importmap">(.*?)<\/script>/s', $html, $map)) {
			$csp->addAllowedScriptDomain("'sha256-" . base64_encode(hash('sha256', $map[1], true)) . "'");
		}
		$csp->addAllowedStyleDomain("'self'")->allowInlineStyle(true);
		$csp->addAllowedImageDomain("'self'")->addAllowedImageDomain('data:')->addAllowedImageDomain('blob:');
		$csp->addAllowedConnectDomain("'self'")->addAllowedConnectDomain('https://api.open-meteo.com');
		$csp->addAllowedFrameAncestorDomain("'self'");
		$csp->addAllowedFormActionDomain("'self'");
		$response->setContentSecurityPolicy($csp);
		$response->setFeaturePolicy($this->features());
		return $response;
	}

	/** The folder has the version in its name: browsers may keep its files for months. */
	private function version(): string {
		return trim((string)file_get_contents($this->apps->getAppPath(Application::APP_ID) . '/web/current'));
	}

	public function folder(): string {
		return $this->apps->getAppPath(Application::APP_ID) . '/web/' . $this->version();
	}

	/** "Use my place" asks the browser for the position; it stays in the browser. */
	public function features(): FeaturePolicy {
		$policy = new FeaturePolicy();
		$policy->addAllowedGeoLocationDomain("'self'");
		return $policy;
	}
}
