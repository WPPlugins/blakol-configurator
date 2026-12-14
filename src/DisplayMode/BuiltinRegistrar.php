<?php
/**
 * Registers the built-in free display mode on `init`.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\DisplayMode;
defined( 'ABSPATH' ) || exit;
final class BuiltinRegistrar {
	private const INIT_PRIORITY = 5;
	private Registry $registry;
	public function __construct( Registry $registry ) {
		$this->registry = $registry;
	}
	public function register(): void {
		add_action( 'init', [ $this, 'register_all' ], self::INIT_PRIORITY );
	}
	public function register_all(): void {
		$this->registry->register( new EmbeddedMode() );
	}
}
