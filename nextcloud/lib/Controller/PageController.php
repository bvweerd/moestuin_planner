<?php

declare(strict_types=1);

namespace OCA\Moestuin\Controller;

use OCA\Moestuin\AppInfo\Application;
use OCP\App\IAppManager;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\EmptyContentSecurityPolicy;
use OCP\AppFramework\Http\FeaturePolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use OCP\L10N\IFactory;
use OCP\Util;

/**
 * Shows the planner. It runs in a frame, so that its styles and those of Nextcloud do not get in each other's way.
 * The gardens go through WebDAV, straight from the browser: shares, versions and the trash bin are those of Files.
 */
class PageController extends Controller {
	/** Share links hold the whole plan after the #, so they open on the public site, without an account here. */
	private const SHARE = 'https://bvweerd.github.io/moestuin_planner/app/';

	public function __construct(
		IRequest $request,
		private IAppManager $apps,
		private IURLGenerator $urls,
		private IUserSession $session,
		private IFactory $languages,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/')]
	public function index(): TemplateResponse {
		Util::addStyle(Application::APP_ID, 'frame');
		$response = new TemplateResponse(Application::APP_ID, 'main', ['frame' => $this->urls->linkToRoute('moestuin.page.frame')]);
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedFrameDomain("'self'");
		$response->setContentSecurityPolicy($csp);
		$response->setFeaturePolicy($this->features());
		return $response;
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/frame')]
	public function frame(): DataDisplayResponse {
		$html = (string)file_get_contents($this->folder() . '/index.html');
		$uid = $this->session->getUser()?->getUID() ?? '';
		$host = [
			'uid' => $uid,
			'dav' => $this->urls->getWebroot() . '/remote.php/dav',
			'texts' => $this->urls->linkToRoute('moestuin.page.texts', ['code' => 'xx']),
			'jobs' => $this->urls->linkToRoute('moestuin.jobs.read', ['file' => 0]),
			'files' => $this->urls->linkToRoute('files.view.index'),
			'show' => $this->urls->getWebroot() . '/index.php/f/',
			'share' => self::SHARE,
			'lang' => $this->languages->getUserLanguage($this->session->getUser()),
		];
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

	/** The translations: not every web server hands out the .json files of an app. */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/texts/{code}', requirements: ['code' => '[a-z]{2}'])]
	public function texts(string $code): DataDisplayResponse {
		$file = $this->folder() . '/i18n/' . (in_array($code, ['nl', 'sv'], true) ? $code : 'nl') . '.json';
		return new DataDisplayResponse((string)file_get_contents($file), 200, ['Content-Type' => 'application/json; charset=utf-8']);
	}

	/** The folder has the version in its name: browsers may keep its files for months. */
	private function version(): string {
		return trim((string)file_get_contents($this->apps->getAppPath(Application::APP_ID) . '/web/current'));
	}

	private function folder(): string {
		return $this->apps->getAppPath(Application::APP_ID) . '/web/' . $this->version();
	}

	/** "Use my place" asks the browser for the position; it stays in the browser. */
	private function features(): FeaturePolicy {
		$policy = new FeaturePolicy();
		$policy->addAllowedGeoLocationDomain("'self'");
		return $policy;
	}
}
