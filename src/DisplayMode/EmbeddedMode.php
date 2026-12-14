<?php
/**
 * The free in-page display mode, for single-page and multistep FORMs.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\DisplayMode;
defined( 'ABSPATH' ) || exit;
final class EmbeddedMode extends AbstractDisplayMode {
	public function mode(): string {
		return 'embedded';
	}
	public function placement(): string {
		return 'in_page';
	}
	public function label(): string {
		return __( 'Embedded (in product page)', 'blakol-configurator' );
	}
}
