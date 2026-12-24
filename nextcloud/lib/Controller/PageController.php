<?php

declare(strict_types=1);

namespace OCA\Moestuin\Controller;

use OCA\Moestuin\AppInfo\Application;
use OCA\Moestuin\Service\Frame;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use OCP\Util;

/**
 * Shows the planner. It runs in a frame, so that its styles and those of Nextcloud do not get in each other's way.
 * The gardens go through WebDAV, straight from the browser: shares, versions and the trash bin are those of Files.
 */
class PageController extends Controller {
	public function __construct(
		IRequest $request,
		private Frame $frame,
		private IURLGenerator $urls,
		private IUserSession $session,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/')]
	public function index(?int $file = null): TemplateResponse {
		Util::addStyle(Application::APP_ID, 'frame');
		$response = new TemplateResponse(Application::APP_ID, 'main', ['frame' => $this->urls->linkToRoute('moestuin.page.frame', $file === null ? [] : ['file' => $file])]);
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedFrameDomain("'self'");
		$response->setContentSecurityPolicy($csp);
		$response->setFeaturePolicy($this->frame->features());
		return $response;
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/frame')]
	public function frame(?int $file = null): DataDisplayResponse {
		return $this->frame->page($this->session->getUser() ?? throw new \RuntimeException('no user'), $file === null ? [] : ['file' => (string)$file]);
	}

	/** The translations: not every web server hands out the .json files of an app. Nothing of a user, so also for the page in the app of a phone. */
	#[PublicPage]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/texts/{code}', requirements: ['code' => '[a-z]{2}'])]
	public function texts(string $code): DataDisplayResponse {
		$file = $this->frame->folder() . '/i18n/' . (in_array($code, ['nl', 'sv'], true) ? $code : 'nl') . '.json';
		return new DataDisplayResponse((string)file_get_contents($file), 200, ['Content-Type' => 'application/json; charset=utf-8']);
	}
}
