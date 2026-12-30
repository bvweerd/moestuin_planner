<?php

declare(strict_types=1);

namespace OCA\Moestuin\Controller;

use OCA\Moestuin\AppInfo\Application;
use OCA\Moestuin\Service\Jobs;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\IUser;
use OCP\IUserSession;

/** What a user chose for the jobs of a garden: in which calendar, and on which day a mail. Only about files this user can see. */
class JobsController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $session,
		private Jobs $jobs,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[FrontpageRoute(verb: 'GET', url: '/jobs/{file}', requirements: ['file' => '\d+'])]
	public function read(int $file): JSONResponse {
		return $this->with($file, fn (IUser $user): array => $this->shown($user, $this->jobs->read($user->getUID(), $file)));
	}

	/** Only what is in the request changes. */
	#[NoAdminRequired]
	#[FrontpageRoute(verb: 'PUT', url: '/jobs/{file}', requirements: ['file' => '\d+'])]
	public function write(int $file): JSONResponse {
		return $this->with($file, fn (IUser $user): array => $this->shown($user, $this->jobs->write($user->getUID(), $file, $this->request->getParams())));
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 3600)]
	#[FrontpageRoute(verb: 'POST', url: '/jobs/{file}/mail', requirements: ['file' => '\d+'])]
	public function mail(int $file): JSONResponse {
		return $this->with($file, fn (IUser $user): array => ['sent' => $this->jobs->send($user, $this->jobs->clean($this->request->getParams() + $this->jobs->read($user->getUID(), $file)), true)]);
	}

	/** @param \Closure(IUser): array $do */
	private function with(int $file, \Closure $do): JSONResponse {
		$user = $this->session->getUser();
		if ($user === null || !$this->jobs->has($user->getUID(), $file)) {
			return new JSONResponse([], Http::STATUS_NOT_FOUND);
		}
		return new JSONResponse($do($user));
	}

	private function shown(IUser $user, array $set): array {
		return ['calendar' => $set['calendar'], 'task' => $set['task'], 'event' => $set['event'], 'remind' => $set['remind'], 'mail' => $set['mail'], 'email' => $user->getEMailAddress() ?? ''];
	}
}
