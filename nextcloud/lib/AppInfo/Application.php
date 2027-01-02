<?php

declare(strict_types=1);

namespace OCA\Moestuin\AppInfo;

use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCA\Moestuin\Direct\Listener;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\DirectEditing\RegisterDirectEditorEvent;
use OCP\Files\Events\Node\NodeCopiedEvent;
use OCP\Files\Events\Node\NodeCreatedEvent;
use OCP\Files\Events\Node\NodeRenamedEvent;
use OCP\Files\Events\Node\NodeWrittenEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'moestuin';
	/** The end of the file names, and the file type that Nextcloud gives them (Direct/Listener.php). */
	public const EXT = '.moestuin.json', MIME = 'application/x-moestuin';
	/** The folder with pictures beside the plans, if this app has one. */
	public const PHOTOS = 'moestuin-photos';
	/** Texts of l10n/. */
	public const NAME = 'Kitchen garden', NEW = 'New garden', OPEN = 'Open in the garden planner';

	/** The folder of index.html in the site, and the public site: a share link holds the whole plan after the #, so it opens there, without an account here. */
	public const HOME = 'app', SHARE = 'https://bvweerd.github.io/moestuin_planner/app/';
	/** Other hosts: those that scripts come from, and those that the app asks something (the forecast). */
	public const LIBRARIES = [], CONNECT = ['https://api.open-meteo.com'];
	/** "Use my place" asks the browser for the position. */
	public const PLACE = true;
	/** Addresses of this server that the app needs besides the usual ones: name => route. */
	public const ROUTES = ['jobs' => ['moestuin.jobs.read', ['file' => 0]]];

	public function __construct(array $urlParams = []) {
		parent::__construct(self::APP_ID, $urlParams);
	}

	public function register(IRegistrationContext $context): void {
		foreach ([RegisterDirectEditorEvent::class, LoadAdditionalScriptsEvent::class, NodeWrittenEvent::class, NodeCreatedEvent::class, NodeRenamedEvent::class, NodeCopiedEvent::class] as $event) {
			$context->registerEventListener($event, Listener::class);
		}
	}

	public function boot(IBootContext $context): void {
	}
}
