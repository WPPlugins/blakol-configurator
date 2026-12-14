<?php
/**
 * Base class for every display mode.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\DisplayMode;
defined( 'ABSPATH' ) || exit;
abstract class AbstractDisplayMode {
	public const TARGET_FORM_ROOT = 'form_root';
	public const TARGET_BODY = 'body';
	abstract public function mode(): string;
	abstract public function placement(): string;
	public function label(): string {
		return $this->mode();
	}
	public function mount_target(): string {
		return self::TARGET_FORM_ROOT;
	}
}
